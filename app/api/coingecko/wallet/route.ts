import { SOL_MINT } from '@/lib/catalog'
import { cgConfig, onchainWalletBalances } from '@/lib/coingecko'
import { classifyHolding, quoteHoldings } from '@/lib/quote'
import { readWalletHoldings } from '@/lib/solana-server'
import type { ProtectedAsset } from '@/lib/types'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const address = url.searchParams.get('address')?.trim() || ''
  const cluster = url.searchParams.get('cluster') === 'devnet' ? 'devnet' : 'mainnet'
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
    return Response.json({ error: 'Enter a Solana address.' }, { status: 400 })
  }

  const notes: string[] = []
  let source: 'coingecko' | 'rpc' = 'rpc'
  let holdings: ProtectedAsset[] = []

  if (cluster === 'mainnet') {
    const onchain = await onchainWalletBalances(address)
    if (onchain && onchain.length) {
      source = 'coingecko'
      holdings = onchain.map((row) =>
        classifyHolding({
          mint: row.mint,
          symbol: row.symbol,
          name: row.name,
          decimals: row.decimals,
          amount: row.amount,
        }),
      )
      holdings = holdings.map((asset) => {
        const match = onchain.find((row) => row.mint === asset.mint)
        return match?.coinId ? { ...asset, coinId: asset.coinId || match.coinId } : asset
      })
    }
  }

  let sol = 0
  if (!holdings.length) {
    try {
      const rpc = await readWalletHoldings(address, cluster)
      sol = rpc.sol
      if (rpc.sol > 0) {
        holdings.push(
          classifyHolding({
            mint: SOL_MINT,
            symbol: 'SOL',
            name: 'Solana',
            decimals: 9,
            amount: rpc.sol,
          }),
        )
      }
      for (const token of rpc.tokens.slice(0, 24)) {
        holdings.push(
          classifyHolding({
            mint: token.mint,
            symbol: token.symbol || token.mint.slice(0, 4),
            name: token.name || `SPL ${token.mint.slice(0, 4)}`,
            decimals: token.decimals,
            amount: token.amount,
          }),
        )
      }
      if (cluster === 'devnet') {
        notes.push('Devnet balances are read from Solana RPC. Dollar values use CoinGecko mainnet prices for known assets.')
      } else {
        notes.push('CoinGecko wallet balances were unavailable, so holdings were read from Solana RPC and priced with CoinGecko.')
      }
    } catch (error) {
      notes.push(error instanceof Error ? error.message : 'Wallet read failed.')
    }
  } else {
    sol = holdings.find((asset) => asset.native)?.amount ?? 0
  }

  const { quotes, notes: quoteNotes } = await quoteHoldings(holdings, { depth: true })
  const ranked = [...quotes].sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0))
  return Response.json({
    poweredBy: 'CoinGecko API',
    tier: cgConfig().tier,
    cluster,
    source,
    address,
    sol,
    assets: ranked,
    notes: [...notes, ...quoteNotes],
    fetchedAt: Date.now(),
  })
}
