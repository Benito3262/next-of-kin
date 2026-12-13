import type { AssetCategory, LiquidityBadge } from './types'
import { formatCompactUsd } from './format'

const CASH = new Set(['USDC', 'USDT', 'PYUSD', 'USDS', 'USD1', 'USDG', 'FDUSD', 'UXD'])

export function gradeLiquidity(input: {
  category: AssetCategory
  symbol: string
  reserveUsd: number | null
  volume24h: number | null
  valueUsd: number | null
}): LiquidityBadge {
  const { category, symbol, reserveUsd, volume24h, valueUsd } = input
  if (valueUsd != null && valueUsd > 0 && valueUsd < 1) {
    return {
      tier: 'illiquid',
      label: 'Illiquid / Dust',
      detail: 'This slice is worth under a dollar. Moving it can cost more than it returns.',
      source: 'volume',
    }
  }

  if (category === 'stablecoin' && CASH.has(symbol.toUpperCase())) {
    return {
      tier: 'instant',
      label: 'Instant Cash',
      detail:
        reserveUsd != null
          ? `Dollar stablecoin. About ${formatCompactUsd(reserveUsd)} of Solana pool depth is behind it.`
          : 'Dollar stablecoin on Solana. An heir can treat a deep stablecoin balance like cash.',
      source: reserveUsd != null ? 'depth' : 'stable',
    }
  }

  if (category === 'nft') {
    const traded = (volume24h ?? 0) >= 2_000
    return {
      tier: traded ? 'thin' : 'illiquid',
      label: traded ? 'Thin Liquidity — sell in slices' : 'Illiquid / Dust',
      detail: traded
        ? `Floor is not cash. The collection traded about ${formatCompactUsd(volume24h)} in 24h. Accepting a bid is slower than selling USDC.`
        : 'Little recent sale volume. A floor price is a reference, not money an heir can spend today.',
      source: 'nft',
    }
  }

  if (reserveUsd != null) {
    const volume = volume24h ?? 0
    if (reserveUsd >= 5_000_000 && volume >= 500_000) {
      return {
        tier: 'instant',
        label: 'Instant Cash',
        detail: `About ${formatCompactUsd(reserveUsd)} sits in pools, with ${formatCompactUsd(volume)} traded in 24h.`,
        source: 'depth',
      }
    }
    if (reserveUsd >= 250_000 && volume >= 25_000) {
      return {
        tier: 'liquid',
        label: 'Liquid',
        detail: `Pool depth is about ${formatCompactUsd(reserveUsd)}. A patient sale should land near the quoted price.`,
        source: 'depth',
      }
    }
    if (reserveUsd >= 8_000 || volume >= 2_000) {
      return {
        tier: 'thin',
        label: 'Thin Liquidity — sell in slices',
        detail: `Only about ${formatCompactUsd(reserveUsd)} of pool depth. Selling the whole position at once can move the price.`,
        source: 'depth',
      }
    }
    return {
      tier: 'illiquid',
      label: 'Illiquid / Dust',
      detail: 'Pools are too shallow for a reliable market sale. Transfer the token, or wait for a buyer.',
      source: 'depth',
    }
  }

  const volume = volume24h ?? 0
  if (volume >= 25_000_000) {
    return {
      tier: 'liquid',
      label: 'Liquid',
      detail: `About ${formatCompactUsd(volume)} traded in 24h. Pool depth was not returned, so this grade uses CoinGecko volume.`,
      source: 'volume',
    }
  }
  if (volume >= 150_000) {
    return {
      tier: 'thin',
      label: 'Thin Liquidity — sell in slices',
      detail: `24h volume is ${formatCompactUsd(volume)}. Depth was unavailable — sell in smaller clips rather than all at once.`,
      source: 'volume',
    }
  }
  return {
    tier: 'illiquid',
    label: 'Illiquid / Dust',
    detail: 'Little recorded volume, and pool depth was unavailable. Do not assume this can be sold quickly.',
    source: 'volume',
  }
}
