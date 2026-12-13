export type CgTier = 'pro' | 'demo' | 'public'

export function cgConfig(): { base: string; headers: Record<string, string>; tier: CgTier; hasKey: boolean } {
  const key = process.env.COINGECKO_API_KEY?.trim() || ''
  const requested = (process.env.COINGECKO_API_TIER || 'demo').toLowerCase()
  const pro = requested === 'pro' && Boolean(key)
  return {
    base: pro ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3',
    headers: {
      accept: 'application/json',
      ...(key ? { [pro ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key']: key } : {}),
    },
    tier: pro ? 'pro' : key ? 'demo' : 'public',
    hasKey: Boolean(key),
  }
}

type CacheEntry = { at: number; body: unknown }
const cache = new Map<string, CacheEntry>()
const TTL_MS = 45_000

export async function cgFetch<T>(
  path: string,
  params?: Record<string, string | number | undefined>,
  ttl = TTL_MS,
): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  const cfg = cgConfig()
  const url = new URL(`${cfg.base}${path}`)
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value))
  }
  const cacheKey = url.toString()
  const hit = cache.get(cacheKey)
  if (hit && Date.now() - hit.at < ttl) return { ok: true, data: hit.body as T }

  let lastError = 'CoinGecko request failed'
  let lastStatus = 0
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: cfg.headers,
        cache: 'no-store',
        signal: AbortSignal.timeout(12_000),
      })
      const text = await response.text()
      if (response.status === 429 || response.status >= 500) {
        lastStatus = response.status
        lastError = text.slice(0, 180) || `CoinGecko returned ${response.status}`
        await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)))
        continue
      }
      if (!response.ok) {
        return { ok: false, status: response.status, error: text.slice(0, 280) }
      }
      const data = (text ? JSON.parse(text) : {}) as T
      cache.set(cacheKey, { at: Date.now(), body: data })
      return { ok: true, data }
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError
      await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)))
    }
  }
  return { ok: false, status: lastStatus, error: lastError }
}

export interface SimplePriceRow {
  usd?: number
  usd_24h_vol?: number
  usd_24h_change?: number
}

export async function priceByIds(ids: string[]): Promise<Record<string, SimplePriceRow>> {
  const unique = [...new Set(ids.filter(Boolean))]
  const merged: Record<string, SimplePriceRow> = {}
  for (let index = 0; index < unique.length; index += 80) {
    const slice = unique.slice(index, index + 80)
    const result = await cgFetch<Record<string, SimplePriceRow>>('/simple/price', {
      ids: slice.join(','),
      vs_currencies: 'usd',
      include_24hr_change: 'true',
      include_24hr_vol: 'true',
    })
    if (result.ok) Object.assign(merged, result.data)
  }
  return merged
}

export function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value)
  return null
}

export interface OnchainToken {
  priceUsd: number | null
  reserveUsd: number | null
  volume24h: number | null
  name?: string
  symbol?: string
  decimals?: number
  coinId?: string
}

export async function onchainToken(mint: string): Promise<OnchainToken | null> {
  if (!mint || mint.startsWith('nft:')) return null
  const result = await cgFetch<{ data?: { attributes?: Record<string, unknown> } }>(
    `/onchain/networks/solana/tokens/${mint}`,
  )
  if (!result.ok) return null
  const attributes = result.data.data?.attributes
  if (!attributes) return null
  const volume = attributes.volume_usd
  const volume24h =
    volume && typeof volume === 'object' ? asNumber((volume as { h24?: unknown }).h24) : asNumber(volume)
  return {
    priceUsd: asNumber(attributes.price_usd),
    reserveUsd: asNumber(attributes.total_reserve_in_usd),
    volume24h,
    name: typeof attributes.name === 'string' ? attributes.name : undefined,
    symbol: typeof attributes.symbol === 'string' ? attributes.symbol : undefined,
    decimals: typeof attributes.decimals === 'number' ? attributes.decimals : undefined,
    coinId: typeof attributes.coingecko_coin_id === 'string' ? attributes.coingecko_coin_id : undefined,
  }
}

export interface WalletBalanceRow {
  mint: string
  symbol: string
  name: string
  decimals: number
  amount: number
  priceUsd: number | null
  valueUsd: number | null
  change24h: number | null
  reserveUsd: number | null
  coinId?: string
}

export async function onchainWalletBalances(address: string): Promise<WalletBalanceRow[] | null> {
  const result = await cgFetch<{ data?: { attributes?: { balances?: Array<Record<string, unknown>> } } }>(
    `/onchain/wallets/${address}/balances`,
    { networks: 'solana', per_page: 50, sort: 'value_usd_desc' },
  )
  if (!result.ok) return null
  const balances = result.data.data?.attributes?.balances
  if (!Array.isArray(balances)) return null
  return balances
    .map((row) => {
      const amount = asNumber(row.balance) ?? 0
      return {
        mint: String(row.address ?? ''),
        symbol: String(row.symbol ?? 'UNKNOWN'),
        name: String(row.name ?? row.symbol ?? 'Unknown token'),
        decimals: typeof row.decimals === 'number' ? row.decimals : 0,
        amount,
        priceUsd: asNumber(row.price_usd),
        valueUsd: asNumber(row.value_usd),
        change24h: asNumber(row.h24_price_change_percentage),
        reserveUsd: asNumber(row.total_reserve_in_usd),
        coinId: typeof row.coingecko_coin_id === 'string' ? row.coingecko_coin_id : undefined,
      }
    })
    .filter((row) => row.mint && row.amount > 0)
}
