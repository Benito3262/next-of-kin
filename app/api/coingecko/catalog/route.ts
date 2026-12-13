import { cgConfig } from '@/lib/coingecko'
import { buildCatalog } from '@/lib/quote'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  const { quotes, notes } = await buildCatalog()
  const config = cgConfig()
  return Response.json({
    poweredBy: 'CoinGecko API',
    tier: config.tier,
    assets: quotes,
    notes,
    fetchedAt: Date.now(),
  })
}
