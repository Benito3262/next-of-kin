import { cgConfig } from '@/lib/coingecko'
import { quoteHoldings } from '@/lib/quote'
import type { ProtectedAsset } from '@/lib/types'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: Request) {
  const body = (await request.json()) as { assets?: ProtectedAsset[] }
  const assets = Array.isArray(body.assets) ? body.assets.slice(0, 40) : []
  const { quotes, notes } = await quoteHoldings(assets, { depth: true })
  const totalUsd = quotes.reduce((sum, quote) => sum + (quote.valueUsd ?? 0), 0)
  return Response.json({
    poweredBy: 'CoinGecko API',
    tier: cgConfig().tier,
    quotes,
    totalUsd,
    notes,
    fetchedAt: Date.now(),
  })
}
