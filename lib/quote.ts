import { CATALOG, NFT_CATALOG, TOKEN_CATALOG, catalogByMint, catalogBySymbol, type CatalogSeed } from './catalog'
import { asNumber, cgFetch, onchainToken, priceByIds, type SimplePriceRow } from './coingecko'
import { gradeLiquidity } from './liquidity'
import type { AssetCategory, AssetQuote, ProtectedAsset } from './types'

interface NftPayload {
  id?: string
  name?: string
  symbol?: string
  floor_price?: { usd?: number }
  floor_price_in_usd_24h_percentage_change?: number
  volume_24h?: { usd?: number }
  asset_platform_id?: string
}

function emptyQuote(asset: ProtectedAsset, partial: Partial<AssetQuote> = {}): AssetQuote {
  const priceUsd = partial.priceUsd ?? null
  const valueUsd = partial.valueUsd ?? (priceUsd != null ? priceUsd * asset.amount : null)
  const volume24h = partial.volume24h ?? null
  const reserveUsd = partial.reserveUsd ?? null
  return {
    ...asset,
    priceUsd,
    change24h: partial.change24h ?? null,
    valueUsd,
    volume24h,
    reserveUsd,
    liquidity: gradeLiquidity({
      category: asset.category,
      symbol: asset.symbol,
      reserveUsd,
      volume24h,
      valueUsd,
    }),
  }
}

async function mapPool<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = []
  for (let index = 0; index < items.length; index += limit) {
    const slice = items.slice(index, index + limit)
    results.push(...(await Promise.all(slice.map((item) => worker(item)))))
  }
  return results
}

export async function quoteHoldings(
  assets: ProtectedAsset[],
  options: { depth?: boolean } = {},
): Promise<{ quotes: AssetQuote[]; notes: string[] }> {
  const notes: string[] = []
  const ids = assets.map((asset) => asset.coinId).filter((id): id is string => Boolean(id))
  const prices = await priceByIds(ids)
  if (ids.length && Object.keys(prices).length === 0) {
    notes.push('CoinGecko price request returned no rows. Values may be incomplete.')
  }

  const depthTargets = options.depth
    ? assets.filter((asset) => asset.category !== 'nft' && !asset.mint.startsWith('nft:')).slice(0, 8)
    : []
  const depthEntries = await mapPool(depthTargets, 3, async (asset) => {
    const row = await onchainToken(asset.mint)
    return [asset.mint, row] as const
  })
  const depth = new Map(depthEntries)
  if (options.depth && depthTargets.length && [...depth.values()].every((row) => !row)) {
    notes.push('Onchain pool depth was unavailable. Liquidity grades use 24h volume.')
  }

  const nftIds = assets.map((asset) => asset.nftId).filter((id): id is string => Boolean(id))
  const nftEntries = await mapPool(nftIds, 3, async (id) => {
    const result = await cgFetch<NftPayload>(`/nfts/${id}`)
    return [id, result.ok ? result.data : null] as const
  })
  const nfts = new Map(nftEntries)

  const quotes = assets.map((asset) => {
    const spot = asset.coinId ? prices[asset.coinId] : undefined
    const chain = depth.get(asset.mint)
    const nft = asset.nftId ? nfts.get(asset.nftId) : undefined
    if (asset.category === 'nft' || asset.nftId) {
      const floor = asNumber(nft?.floor_price?.usd)
      const volume = asNumber(nft?.volume_24h?.usd)
      const change = asNumber(nft?.floor_price_in_usd_24h_percentage_change)
      const quote = emptyQuote(asset, {
        priceUsd: floor,
        change24h: change,
        volume24h: volume,
        valueUsd: floor != null ? floor * asset.amount : null,
      })
      if (floor == null) {
        quote.liquidity = {
          tier: 'thin',
          label: 'Floor unavailable',
          detail: 'CoinGecko did not return a floor for this collection on this request. Try again in a moment.',
          source: 'nft',
        }
      }
      return quote
    }
    const priceUsd = chain?.priceUsd ?? spot?.usd ?? null
    const volume24h = chain?.volume24h ?? spot?.usd_24h_vol ?? null
    const change24h = spot?.usd_24h_change ?? null
    return emptyQuote(asset, {
      priceUsd,
      change24h,
      volume24h,
      reserveUsd: chain?.reserveUsd ?? null,
      valueUsd: priceUsd != null ? priceUsd * asset.amount : null,
    })
  })

  return { quotes, notes }
}

interface MarketCoin {
  id: string
  symbol: string
  name: string
  current_price: number | null
  price_change_percentage_24h: number | null
  total_volume: number | null
  image?: string
}

function classifySymbol(symbol: string, name: string): AssetCategory {
  const blob = `${symbol} ${name}`.toLowerCase()
  if (/(usdc|usdt|pyusd|usds|usd1|usdg|fdusd)/.test(blob)) return 'stablecoin'
  if (blob.includes('xstock') || blob.includes('tokenized') || blob.endsWith('x')) return 'rwa'
  return 'memecoin'
}

export async function buildCatalog(): Promise<{ quotes: AssetQuote[]; notes: string[] }> {
  const notes: string[] = []
  const seeds = new Map<string, CatalogSeed>(CATALOG.map((asset) => [asset.mint, asset]))

  const markets = await cgFetch<MarketCoin[]>('/coins/markets', {
    vs_currency: 'usd',
    category: 'xstocks-ecosystem',
    order: 'volume_desc',
    per_page: 20,
    page: 1,
    sparkline: 'false',
    price_change_percentage: '24h',
  })
  if (!markets.ok) notes.push('Tokenized-stock category feed was unavailable. Showing the curated xStock list.')

  const extraPrices: Record<string, SimplePriceRow> = {}
  if (markets.ok) {
    for (const coin of markets.data) {
      const known = catalogBySymbol(coin.symbol)
      if (!known) continue
      extraPrices[known.coinId || coin.id] = {
        usd: coin.current_price ?? undefined,
        usd_24h_change: coin.price_change_percentage_24h ?? undefined,
        usd_24h_vol: coin.total_volume ?? undefined,
      }
    }
  }

  const holdings: ProtectedAsset[] = [...seeds.values()].map((seed) => ({
    mint: seed.mint,
    symbol: seed.symbol,
    name: seed.name,
    category: seed.category,
    amount: 0,
    decimals: seed.decimals,
    coinId: seed.coinId,
    nftId: seed.nftId,
    native: seed.native,
  }))

  const quoted = await quoteHoldings(holdings, { depth: false })
  const quotes = quoted.quotes.map((quote) => {
    const extra = quote.coinId ? extraPrices[quote.coinId] : undefined
    if (!extra) return quote
    const priceUsd = quote.priceUsd ?? extra.usd ?? null
    const volume24h = quote.volume24h ?? extra.usd_24h_vol ?? null
    const change24h = quote.change24h ?? extra.usd_24h_change ?? null
    return {
      ...quote,
      priceUsd,
      volume24h,
      change24h,
      valueUsd: priceUsd != null ? priceUsd * quote.amount : null,
      liquidity: gradeLiquidity({
        category: quote.category,
        symbol: quote.symbol,
        reserveUsd: quote.reserveUsd,
        volume24h,
        valueUsd: 0,
      }),
    }
  })

  notes.push(...quoted.notes)
  if (!quotes.some((quote) => quote.priceUsd != null)) {
    notes.push('Live prices are temporarily unavailable.')
  }
  return { quotes, notes }
}

export function seedToAsset(seed: CatalogSeed, amount = 0): ProtectedAsset {
  return {
    mint: seed.mint,
    symbol: seed.symbol,
    name: seed.name,
    category: seed.category,
    amount,
    decimals: seed.decimals,
    coinId: seed.coinId,
    nftId: seed.nftId,
    native: seed.native,
  }
}

export function classifyHolding(input: {
  mint: string
  symbol: string
  name: string
  decimals: number
  amount: number
}): ProtectedAsset {
  const known = catalogByMint(input.mint) ?? catalogBySymbol(input.symbol)
  if (known) return { ...seedToAsset(known), amount: input.amount, decimals: input.decimals || known.decimals }
  const nftLike = input.decimals === 0 && input.amount > 0 && input.amount <= 100
  return {
    mint: input.mint,
    symbol: input.symbol || 'UNKNOWN',
    name: input.name || input.symbol || 'Unknown asset',
    category: nftLike ? 'nft' : classifySymbol(input.symbol, input.name),
    amount: input.amount,
    decimals: input.decimals,
  }
}

export const CURATED_TOKEN_COUNT = TOKEN_CATALOG.length
export const CURATED_NFT_COUNT = NFT_CATALOG.length
