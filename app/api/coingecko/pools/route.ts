import { cgFetch } from '@/lib/coingecko'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

interface PoolRow {
  attributes?: {
    name?: string
    reserve_in_usd?: string
    volume_usd?: { h24?: string }
    address?: string
  }
}

export async function GET(request: Request) {
  const mint = new URL(request.url).searchParams.get('mint')?.trim() || ''
  if (!mint || mint.startsWith('nft:') || mint.startsWith('cg:')) {
    return Response.json({ pools: [], poweredBy: 'CoinGecko API', note: 'This row has no Solana pool address.' })
  }
  const result = await cgFetch<{ data?: PoolRow[] }>(`/onchain/networks/solana/tokens/${mint}/pools`, {
    include: 'base_token,quote_token',
    page: 1,
  })
  if (!result.ok) {
    return Response.json({
      pools: [],
      poweredBy: 'CoinGecko API',
      note: 'Pool depth is unavailable on this CoinGecko tier right now.',
      status: result.status,
    })
  }
  const pools = (result.data.data ?? []).slice(0, 5).map((pool) => ({
    name: pool.attributes?.name ?? 'Pool',
    reserveUsd: Number(pool.attributes?.reserve_in_usd ?? 0),
    volume24h: Number(pool.attributes?.volume_usd?.h24 ?? 0),
    address: pool.attributes?.address ?? '',
  }))
  return Response.json({ pools, poweredBy: 'CoinGecko API' })
}
