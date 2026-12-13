import { gradeLiquidity } from '@/lib/liquidity'
import { asNumber, onchainToken } from '@/lib/coingecko'
import { USDC_MINT } from '@/lib/catalog'
import type { AssetCategory } from '@/lib/types'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const inputMint = url.searchParams.get('inputMint') || ''
  const amount = url.searchParams.get('amount') || ''
  const symbol = url.searchParams.get('symbol') || 'TOKEN'
  const category = (url.searchParams.get('category') || 'memecoin') as AssetCategory
  const decimals = Number(url.searchParams.get('decimals') || '0')
  if (!inputMint || inputMint.startsWith('nft:') || inputMint.startsWith('cg:')) {
    return Response.json({
      ok: false,
      error: 'Jupiter quotes need a Solana mint. NFT floors and category-only rows stay as CoinGecko estimates.',
    })
  }
  if (!/^\d+$/.test(amount) || amount === '0') {
    return Response.json({ ok: false, error: 'Amount must be a positive integer in base units.' })
  }

  const params = new URLSearchParams({
    inputMint,
    outputMint: USDC_MINT,
    amount,
    slippageBps: '50',
  })
  const endpoints = [
    `https://lite-api.jup.ag/swap/v1/quote?${params}`,
    `https://quote-api.jup.ag/v6/quote?${params}`,
  ]
  let quote: Record<string, unknown> | null = null
  let error = 'Jupiter quote unavailable.'
  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(12_000) })
      const payload = (await response.json()) as Record<string, unknown>
      if (!response.ok) {
        error = typeof payload.error === 'string' ? payload.error : `Jupiter returned ${response.status}`
        continue
      }
      quote = payload
      break
    } catch (cause) {
      error = cause instanceof Error ? cause.message : error
    }
  }

  const depth = await onchainToken(inputMint)
  const fallbackVolume = asNumber(url.searchParams.get('volume24h'))
  const outAmount = quote ? Number(quote.outAmount ?? 0) / 1_000_000 : null
  const priceImpactPct = quote ? Number(quote.priceImpactPct ?? 0) * 100 : null
  const liquidity = gradeLiquidity({
    category,
    symbol,
    reserveUsd: depth?.reserveUsd ?? null,
    volume24h: depth?.volume24h ?? fallbackVolume,
    valueUsd: outAmount,
  })
  const routePlan = Array.isArray(quote?.routePlan) ? quote?.routePlan : []
  const labels = routePlan
    .map((step) => {
      if (!step || typeof step !== 'object') return null
      const swap = (step as { swapInfo?: { label?: string } }).swapInfo
      return swap?.label ?? null
    })
    .filter((label): label is string => Boolean(label))

  return Response.json({
    ok: Boolean(quote),
    error: quote ? null : error,
    inputMint,
    outputMint: USDC_MINT,
    inAmount: amount,
    decimals,
    outUsdc: outAmount,
    priceImpactPct,
    route: [...new Set(labels)],
    liquidity,
    reserveUsd: depth?.reserveUsd ?? null,
    volume24h: depth?.volume24h ?? fallbackVolume,
    poweredBy: 'CoinGecko API',
    quotedBy: 'Jupiter',
  })
}
