import type { AssetQuote } from './types'

export function formatUsd(value: number | null | undefined, digits = 2): string {
  if (value == null || Number.isNaN(value)) return '—'
  const abs = Math.abs(value)
  if (abs > 0 && abs < 0.01) return value < 0 ? '-<$0.01' : '<$0.01'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)
}

export function formatPrice(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—'
  if (value >= 1000) return formatUsd(value, 0)
  if (value >= 1) return formatUsd(value, 2)
  if (value >= 0.01) return formatUsd(value, 4)
  return `$${value.toPrecision(3)}`
}

export function formatAmount(value: number): string {
  if (!Number.isFinite(value)) return '—'
  if (Math.abs(value) >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`
  if (Math.abs(value) >= 10_000) return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value)
  if (Math.abs(value) >= 1) return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(value)
}

export function formatCompactUsd(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—'
  const abs = Math.abs(value)
  if (abs >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(1)}B`
  if (abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`
  if (abs >= 10_000) return `$${(value / 1_000).toFixed(1)}k`
  return formatUsd(value)
}

export function formatChange(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—'
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(2)}%`
}

export function formatSol(lamports: number): string {
  const sol = lamports / 1_000_000_000
  return `${sol.toLocaleString('en-US', { maximumFractionDigits: 4 })} SOL`
}

export function shortAddress(address: string, lead = 4, tail = 4): string {
  if (!address) return '—'
  if (address.length <= lead + tail + 1) return address
  return `${address.slice(0, lead)}…${address.slice(-tail)}`
}

export function formatDuration(ms: number, demo = false): string {
  if (ms <= 0) return demo ? '0:00' : '0m'
  const totalSeconds = Math.floor(ms / 1000)
  if (demo || totalSeconds < 3600) {
    const minutes = Math.floor(totalSeconds / 60)
    const seconds = totalSeconds % 60
    if (totalSeconds >= 3600 && !demo) {
      const hours = Math.floor(totalSeconds / 3600)
      const remMin = Math.floor((totalSeconds % 3600) / 60)
      return `${hours}h ${remMin}m`
    }
    return `${minutes}:${seconds.toString().padStart(2, '0')}`
  }
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  if (days > 0) return `${days}d ${hours}h`
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  return `${hours}h ${minutes}m`
}

export function formatWhen(ts: number): string {
  if (!ts) return '—'
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(ts)
}

export function sumQuotes(quotes: AssetQuote[]) {
  const groups = { stablecoin: 0, rwa: 0, memecoin: 0, nft: 0 }
  let total = 0
  let weighted = 0
  for (const quote of quotes) {
    const value = quote.valueUsd ?? 0
    groups[quote.category] += value
    total += value
    if (quote.change24h != null) weighted += value * quote.change24h
  }
  return {
    groups,
    total,
    change24h: total > 0 ? weighted / total : null,
  }
}

export function solscanTx(signature: string): string {
  return `https://solscan.io/tx/${signature}?cluster=devnet`
}

export function solscanAccount(address: string, cluster: 'devnet' | 'mainnet' = 'devnet'): string {
  return cluster === 'mainnet'
    ? `https://solscan.io/account/${address}`
    : `https://solscan.io/account/${address}?cluster=devnet`
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

export function looksLikeAddress(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value.trim())
}
