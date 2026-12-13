import { cgConfig, cgFetch, onchainToken, priceByIds } from '@/lib/coingecko'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  const started = Date.now()
  const config = cgConfig()
  const prices = await priceByIds(['solana'])
  const onchain = await onchainToken('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')
  const nft = await cgFetch<{ name?: string; floor_price?: { usd?: number } }>('/nfts/mad-lads')
  return Response.json({
    ok: Boolean(prices.solana?.usd),
    tier: config.tier,
    hasKey: config.hasKey,
    latencyMs: Date.now() - started,
    solPrice: prices.solana?.usd ?? null,
    onchain: Boolean(onchain),
    onchainReserveUsd: onchain?.reserveUsd ?? null,
    nft: nft.ok,
    nftFloorUsd: nft.ok ? nft.data.floor_price?.usd ?? null : null,
    poweredBy: 'CoinGecko API',
  })
}
