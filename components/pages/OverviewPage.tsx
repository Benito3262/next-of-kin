'use client'

import { motion } from 'framer-motion'
import { ArrowUpRight, HeartPulse, LockKeyhole, ScrollText, Users } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useVault } from '@/components/vault-context'
import { CgMark, CountUp, HealthRing, LiquidityPill, PageHeader, Panel } from '@/components/ui'
import { useNow } from '@/components/use-now'
import { api } from '@/lib/client-api'
import { SAMPLE_ESTATE } from '@/lib/catalog'
import { formatChange, formatDuration, formatSol, formatWhen, solscanTx, sumQuotes } from '@/lib/format'
import { PHASE_COPY, phaseSnapshot } from '@/lib/phase'
import { CATEGORIES, CATEGORY_META, type AssetQuote } from '@/lib/types'

const ACTIONS = [
  { href: '/vault', title: 'Lock assets', copy: 'Choose what the estate protects, then sign a Devnet deposit.', icon: LockKeyhole },
  { href: '/beneficiaries', title: 'Name heirs', copy: 'Wallets, emails, and a split that adds up to 100%.', icon: Users },
  { href: '/checkin', title: 'Check in', copy: 'One memo signature resets the clock before the grace window ends.', icon: HeartPulse },
  { href: '/claim', title: 'Heir portal', copy: 'The page a family member opens. Dollars first, wallets second.', icon: ScrollText },
]

export function OverviewPage() {
  const now = useNow()
  const { vault, estate, estateTotal, estateChange, market } = useVault()
  const [sample, setSample] = useState<AssetQuote[]>([])

  useEffect(() => {
    if (vault?.protectedAssets.length) return
    let cancelled = false
    api<{ quotes: AssetQuote[] }>('/api/coingecko/value', {
      method: 'POST',
      body: JSON.stringify({ assets: SAMPLE_ESTATE }),
    })
      .then((data) => {
        if (!cancelled) setSample(data.quotes)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [vault?.protectedAssets.length])

  const live = Boolean(vault?.protectedAssets.length)
  const quotes = live ? estate : sample
  const totals = live ? { total: estateTotal, change24h: estateChange, groups: sumQuotes(estate).groups } : sumQuotes(quotes)
  const phase = vault ? phaseSnapshot(vault, now) : null
  const tape = market.filter((asset) => ['SOL', 'USDC', 'NVDAx', 'BONK'].includes(asset.symbol)).slice(0, 4)

  return (
    <div>
      <PageHeader
        kicker="Estate overview"
        title="What your family"
        accent="would inherit."
        lede="Next of Kin holds a Solana vault in your name. If you stop checking in, the people you named can claim it — without a paid death oracle."
      />

      <div className="mb-4 flex gap-2 overflow-auto pb-1">
        {tape.map((asset) => (
          <div key={asset.mint} className="min-w-[148px] rounded-2xl border border-line bg-panel/70 px-3 py-2">
            <p className="text-[11px] uppercase tracking-[0.14em] text-mist">{asset.symbol}</p>
            <p className="tabular text-sm text-ivory">{asset.priceUsd == null ? '—' : asset.priceUsd >= 1 ? `$${asset.priceUsd.toFixed(2)}` : `$${asset.priceUsd.toPrecision(3)}`}</p>
            <p className={asset.change24h != null && asset.change24h < 0 ? 'text-xs text-coral' : 'text-xs text-jade'}>{formatChange(asset.change24h)}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <Panel className="p-5">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-[0.18em] text-mist">Vault health</p>
            <span className="inline-flex items-center gap-2 text-xs text-ivory">
              <span className={`h-2 w-2 rounded-full ${phase?.phase === 'warning' ? 'bg-amber pulse-dot' : phase?.phase === 'triggered' ? 'bg-coral' : 'bg-jade'}`} />
              {phase ? PHASE_COPY[phase.phase].label : 'Not opened'}
            </span>
          </div>
          <HealthRing
            progress={phase ? phase.progress : 1}
            phase={phase?.phase ?? 'ready'}
            caption={phase ? formatDuration(phase.remainingMs, vault?.demoMode) : '—'}
            sub={vault?.demoMode ? 'Demo clock' : vault ? `${vault.inactivityWeeks} week timer` : 'Connect to begin'}
          />
          <p className="mt-3 text-center text-sm leading-relaxed text-mist">
            {phase ? PHASE_COPY[phase.phase].lede : 'The ring fills once a vault exists. Demo mode compresses the whole countdown into two minutes.'}
          </p>
          {vault ? <p className="mt-3 text-center text-xs text-mist">Last heartbeat {formatWhen(vault.lastCheckIn)}</p> : null}
        </Panel>

        <div className="grid gap-4">
          <Panel className="p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-mist">{live ? 'Protected estate' : 'Sample estate'}</p>
                <p className="mt-1 font-serif text-5xl leading-none text-ivory">
                  <CountUp value={totals.total} />
                </p>
                <p className={totals.change24h != null && totals.change24h < 0 ? 'mt-2 text-sm text-coral' : 'mt-2 text-sm text-jade'}>
                  {formatChange(totals.change24h)} in 24h, weighted by value
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] uppercase tracking-[0.16em] text-mist">Devnet escrow</p>
                <p className="mt-1 text-lg text-ivory tabular">{vault ? formatSol(vault.escrowLamports) : '0 SOL'}</p>
                <CgMark />
              </div>
            </div>
            {!live ? (
              <p className="mt-4 rounded-2xl border border-amber/30 bg-amber/10 px-3 py-2 text-sm text-amber-soft">
                Sample holdings, priced live. Nothing is locked until you connect a wallet and deposit Devnet SOL.
              </p>
            ) : null}
            <div className="mt-5 space-y-3">
              {CATEGORIES.map((category) => {
                const value = totals.groups[category]
                const width = totals.total > 0 ? Math.max(2, (value / totals.total) * 100) : 0
                return (
                  <div key={category}>
                    <div className="mb-1 flex justify-between text-xs text-mist">
                      <span>{CATEGORY_META[category].label}</span>
                      <span className="tabular text-ivory">{value ? `$${value.toLocaleString('en-US', { maximumFractionDigits: 0 })}` : '—'}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-obsidian">
                      <motion.div className="h-full rounded-full bg-gradient-to-r from-emerald to-amber" initial={false} animate={{ width: `${width}%` }} transition={{ duration: 0.6 }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </Panel>

          <div className="grid gap-3 sm:grid-cols-2">
            {ACTIONS.map((action, index) => {
              const Icon = action.icon
              return (
                <motion.div key={action.href} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * index }}>
                  <Link href={action.href} className="group flex h-full items-start justify-between gap-3 rounded-3xl border border-line bg-panel/80 p-4 transition hover:border-jade/40">
                    <div>
                      <Icon className="mb-3 h-4 w-4 text-jade" />
                      <p className="font-medium text-ivory">{action.title}</p>
                      <p className="mt-1 text-sm text-mist">{action.copy}</p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-mist transition group-hover:text-jade" />
                  </Link>
                </motion.div>
              )
            })}
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif text-2xl">Manifest</h2>
            <CgMark />
          </div>
          <ul className="space-y-3">
            {quotes.slice(0, 6).map((quote) => (
              <li key={quote.mint} className="flex items-center justify-between gap-3 border-b border-line/70 pb-3 last:border-0">
                <div>
                  <p className="text-sm text-ivory">{quote.name}</p>
                  <p className="text-xs text-mist">{quote.symbol} · {CATEGORY_META[quote.category].short}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm tabular text-ivory">{quote.valueUsd == null ? '—' : `$${quote.valueUsd.toLocaleString('en-US', { maximumFractionDigits: 0 })}`}</p>
                  <LiquidityPill tier={quote.liquidity.tier} label={quote.liquidity.label} />
                </div>
              </li>
            ))}
            {!quotes.length ? <li className="text-sm text-mist">Prices are loading from CoinGecko.</li> : null}
          </ul>
        </Panel>
        <Panel className="p-5">
          <h2 className="font-serif text-2xl">Recent activity</h2>
          <ul className="mt-3 space-y-3">
            {(vault?.events ?? []).slice(0, 6).map((event) => (
              <li key={event.id} className="flex items-start justify-between gap-3 text-sm">
                <div>
                  <p className="text-ivory">{event.message}</p>
                  <p className="text-xs text-mist">{formatWhen(event.at)}</p>
                </div>
                {event.signature ? (
                  <a className="text-xs text-jade" href={solscanTx(event.signature)} target="_blank" rel="noreferrer">
                    Solscan
                  </a>
                ) : null}
              </li>
            ))}
            {!vault?.events.length ? <li className="text-sm text-mist">Deposits, check-ins, and claim emails will land here. Each onchain step links to Solscan Devnet.</li> : null}
          </ul>
        </Panel>
      </div>
    </div>
  )
}
