'use client'

import { useWallet } from '@solana/wallet-adapter-react'
import { useWalletModal } from '@solana/wallet-adapter-react-ui'
import { motion } from 'framer-motion'
import bs58 from 'bs58'
import { useEffect, useMemo, useState } from 'react'
import { CgMark, Dialog, LiquidityPill, PressButton } from '@/components/ui'
import { useNow } from '@/components/use-now'
import { api } from '@/lib/client-api'
import { SAMPLE_ESTATE, USDC_MINT } from '@/lib/catalog'
import { formatAmount, formatDuration, formatPrice, formatSol, formatUsd, solscanTx, sumQuotes } from '@/lib/format'
import { claimMemo, claimMessage } from '@/lib/messages'
import { phaseSnapshot } from '@/lib/phase'
import { memoInstruction, sendAndConfirm } from '@/lib/solana-client'
import { useConnection } from '@solana/wallet-adapter-react'
import { CATEGORIES, CATEGORY_META, type AssetQuote, type LiquidityBadge, type PublicVault } from '@/lib/types'

export function ClaimPortal({ vaultId }: { vaultId?: string }) {
  const now = useNow()
  const { publicKey, signMessage, sendTransaction, connected } = useWallet()
  const { connection } = useConnection()
  const { setVisible } = useWalletModal()
  const [lookup, setLookup] = useState(vaultId || '')
  const [vault, setVault] = useState<PublicVault | null>(null)
  const [quotes, setQuotes] = useState<AssetQuote[]>([])
  const [sample, setSample] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [claiming, setClaiming] = useState(false)
  const [tx, setTx] = useState('')
  const [convert, setConvert] = useState<AssetQuote | null>(null)

  useEffect(() => {
    if (!vaultId) return
    let cancelled = false
    setLoading(true)
    api<{ vault: PublicVault }>(`/api/vaults/${vaultId}`)
      .then(async (data) => {
        if (cancelled) return
        setVault(data.vault)
        setSample(false)
        if (data.vault.protectedAssets.length) {
          const priced = await api<{ quotes: AssetQuote[] }>('/api/coingecko/value', {
            method: 'POST',
            body: JSON.stringify({ assets: data.vault.protectedAssets }),
          })
          if (!cancelled) setQuotes(priced.quotes)
        } else setQuotes([])
      })
      .catch((cause) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Vault not found.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [vaultId])

  async function loadSample() {
    setLoading(true)
    setError('')
    try {
      const priced = await api<{ quotes: AssetQuote[] }>('/api/coingecko/value', {
        method: 'POST',
        body: JSON.stringify({ assets: SAMPLE_ESTATE }),
      })
      setQuotes(priced.quotes)
      setVault(null)
      setSample(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not price the sample estate.')
    } finally {
      setLoading(false)
    }
  }

  const totals = sumQuotes(quotes)
  const phase = vault ? phaseSnapshot(vault, now) : null
  const wallet = publicKey?.toBase58() || ''
  const heir = vault?.beneficiaries.find((item) => item.wallet === wallet)
  const share = heir?.sharePercent ?? (sample ? 40 : vault?.beneficiaries[0]?.sharePercent ?? 0)
  const shareUsd = totals.total * (share / 100)
  const already = heir ? vault?.claims.some((claim) => claim.wallet === heir.wallet) : false

  async function claim() {
    if (!vault || !publicKey) {
      setVisible(true)
      return
    }
    setClaiming(true)
    setError('')
    try {
      let body: Record<string, string>
      if (signMessage) {
        const issued = Date.now()
        const message = claimMessage(vault.id, publicKey.toBase58(), issued)
        const signatureBytes = await signMessage(new TextEncoder().encode(message))
        body = { wallet: publicKey.toBase58(), mode: 'message', message, signature: bs58.encode(signatureBytes) }
      } else {
        const signature = await sendAndConfirm(connection, sendTransaction, [memoInstruction(publicKey, claimMemo(vault.id))])
        body = { wallet: publicKey.toBase58(), mode: 'memo', signature }
      }
      const updated = await api<{ vault: PublicVault }>(`/api/vaults/${vault.id}/claim`, {
        method: 'POST',
        body: JSON.stringify(body),
      })
      setVault(updated.vault)
      setTx(updated.vault.claims[0]?.signature || '')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Claim failed.')
    } finally {
      setClaiming(false)
    }
  }

  const groups = useMemo(
    () =>
      CATEGORIES.map((category) => ({
        category,
        quotes: quotes.filter((quote) => quote.category === category && (quote.amount > 0 || (quote.valueUsd ?? 0) > 0)),
        total: totals.groups[category],
      })).filter((group) => group.quotes.length),
    [quotes, totals.groups],
  )

  return (
    <div>
      {!vaultId ? (
        <div className="mb-4 flex flex-wrap items-end gap-2">
          <label className="min-w-[220px] flex-1 text-sm">
            <span className="mb-1.5 block text-[11px] uppercase tracking-[0.16em] text-mist">Vault id from the email</span>
            <input value={lookup} onChange={(event) => setLookup(event.target.value)} className="w-full rounded-2xl border border-line bg-panel px-3 py-2.5" placeholder="nk_…" />
          </label>
          <PressButton onClick={() => lookup.trim() && (window.location.href = `/claim/${lookup.trim()}`)}>Open claim</PressButton>
          <PressButton tone="ghost" onClick={() => void loadSample()}>
            Read a sample letter
          </PressButton>
        </div>
      ) : null}

      <article className="paper rounded-[28px] border border-[#e7decc] bg-paper p-5 shadow-paper sm:p-8">
        <p className="text-[11px] uppercase tracking-[0.22em] text-[#8a5a12]">Heir claim portal</p>
        <h1 className="mt-2 font-serif text-4xl leading-[0.95] text-ink sm:text-5xl">
          {sample ? 'A sample of what an heir reads.' : vault ? `${vault.ownerName} named you.` : loading ? 'Opening the letter…' : 'This claim link is waiting.'}
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#3c3832]">
          {sample
            ? 'The dollars below are live CoinGecko prices on an example basket. A real claim uses your family vault and sends Devnet SOL to the wallet in the email.'
            : 'You do not need to understand exchanges to read this. The number is your share of the estate in US dollars. The button sends only your onchain share to a Solana wallet you control.'}
        </p>

        <div className="mt-6 grid gap-4 md:grid-cols-[1.1fr_0.9fr]">
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#8a5a12]">Your inheritance</p>
            <p className="mt-1 font-serif text-5xl text-ink tabular">{formatUsd(shareUsd)}</p>
            <p className="mt-2 text-sm text-[#5c564c]">
              {share}% of an estate valued at {formatUsd(totals.total)}.
              {vault ? ` Devnet escrow holds ${formatSol(vault.escrowLamports)}.` : ''}
            </p>
          </div>
          <div className="rounded-3xl bg-paper2 p-4">
            <p className="text-sm text-[#3c3832]">
              {phase?.phase === 'triggered'
                ? 'The waiting period is over. You can claim.'
                : phase
                  ? `Not claimable yet. ${formatDuration(phase.remainingMs, vault?.demoMode)} left on the owner’s clock.`
                  : sample
                    ? 'Sample only. Claiming is enabled on a real vault after the inactivity timer ends.'
                    : 'Paste the vault id from the email, or ask the owner for the claim link.'}
            </p>
            <div className="mt-3">
              <CgMark paper />
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-3 md:grid-cols-2">
          {groups.map((group) => (
            <section key={group.category} className="rounded-3xl border border-[#e4dccb] bg-white/60 p-4">
              <div className="flex items-baseline justify-between">
                <h2 className="font-serif text-2xl">{CATEGORY_META[group.category].label}</h2>
                <p className="text-sm tabular">{formatUsd(group.total)}</p>
              </div>
              <p className="mt-1 text-xs text-[#6d675c]">{CATEGORY_META[group.category].hint}</p>
              <ul className="mt-3 space-y-3">
                {group.quotes.map((quote) => (
                  <li key={quote.mint} className="border-t border-[#efe6d4] pt-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium">{quote.name}</p>
                        <p className="text-xs text-[#6d675c]">
                          {formatAmount(quote.amount)} {quote.symbol} · {formatPrice(quote.priceUsd)}
                        </p>
                      </div>
                      <p className="text-sm tabular">{formatUsd(quote.valueUsd)}</p>
                    </div>
                    <div className="mt-2">
                      <LiquidityPill tier={quote.liquidity.tier} label={quote.liquidity.label} paper />
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-[#3c3832]">{quote.liquidity.detail}</p>
                    {quote.category !== 'nft' && !quote.mint.startsWith('cg:') ? (
                      <button type="button" className="mt-2 text-sm text-[#0f6a46] underline" onClick={() => setConvert(quote)}>
                        Estimate a safe conversion to USDC
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            disabled={claiming || sample || !vault || phase?.phase !== 'triggered' || already}
            onClick={() => (connected ? void claim() : setVisible(true))}
            className="rounded-full bg-ink px-5 py-3 text-sm text-paper disabled:opacity-40"
          >
            {claiming ? 'Waiting for approval…' : already ? 'Already claimed' : connected ? 'Claim to this wallet' : 'Connect wallet to claim'}
          </motion.button>
          {tx ? (
            <a className="text-sm text-[#0f6a46]" href={solscanTx(tx)} target="_blank" rel="noreferrer">
              Claim transaction on Solscan
            </a>
          ) : null}
        </div>
        {error ? <p className="mt-3 text-sm text-[#9a3b28]">{error}</p> : null}
        <p className="mt-4 text-xs leading-relaxed text-[#6d675c]">
          The approval proves this wallet is yours and does not move the estate by itself. Next of Kin then sends your SOL share from the Devnet escrow. Dollar values are not a promise that every token can be sold at that price — read the liquidity notes first.
          {heir ? '' : vault && connected ? ' This connected wallet is not on the heir list.' : ''}
        </p>
      </article>

      <ConvertDrawer asset={convert} onClose={() => setConvert(null)} />
    </div>
  )
}

function ConvertDrawer({ asset, onClose }: { asset: AssetQuote | null; onClose: () => void }) {
  const [portion, setPortion] = useState(25)
  const [quote, setQuote] = useState<{
    ok: boolean
    error?: string | null
    outUsdc?: number | null
    priceImpactPct?: number | null
    route?: string[]
    liquidity?: LiquidityBadge
    reserveUsd?: number | null
  } | null>(null)
  const [pools, setPools] = useState<Array<{ name: string; reserveUsd: number; volume24h: number }>>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!asset) return
    const amount = asset.amount * (portion / 100)
    const raw = Math.max(1, Math.round(amount * 10 ** asset.decimals))
    let cancelled = false
    setLoading(true)
    Promise.all([
      api<NonNullable<typeof quote>>(
        `/api/jupiter/quote?inputMint=${asset.mint}&amount=${raw}&symbol=${asset.symbol}&category=${asset.category}&decimals=${asset.decimals}&volume24h=${asset.volume24h ?? ''}`,
      ),
      api<{ pools: Array<{ name: string; reserveUsd: number; volume24h: number }> }>(`/api/coingecko/pools?mint=${asset.mint}`),
    ])
      .then(([nextQuote, poolData]) => {
        if (cancelled) return
        setQuote(nextQuote)
        setPools(poolData.pools || [])
      })
      .catch((cause) => {
        if (!cancelled) setQuote({ ok: false, error: cause instanceof Error ? cause.message : 'Quote failed' })
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [asset, portion])

  const slices = asset?.liquidity.tier === 'illiquid' ? 8 : asset?.liquidity.tier === 'thin' ? 4 : 1
  const spot = asset?.priceUsd != null ? asset.priceUsd * asset.amount * (portion / 100) : null

  return (
    <Dialog open={Boolean(asset)} title="Safe convert to USDC" onClose={onClose}>
      {asset ? (
        <div className="space-y-4">
          <p className="text-sm text-mist">
            This estimates selling {asset.symbol} for USDC ({USDC_MINT.slice(0, 4)}…). It does not place a trade. Jupiter provides the route. CoinGecko provides the liquidity warning.
          </p>
          <div className="flex gap-2">
            {[25, 50, 100].map((value) => (
              <button key={value} type="button" onClick={() => setPortion(value)} className={`rounded-full px-3 py-1.5 text-sm ${portion === value ? 'bg-emerald text-ivory' : 'border border-line text-mist'}`}>
                {value}%
              </button>
            ))}
          </div>
          <div className="rounded-2xl border border-line p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-mist">Estimated USDC</p>
            <p className="mt-1 font-serif text-4xl text-ivory">{loading ? '…' : formatUsd(quote?.outUsdc)}</p>
            <p className="mt-2 text-sm text-mist">CoinGecko spot for this slice: {formatUsd(spot)}</p>
            {quote?.priceImpactPct != null ? <p className="text-sm text-amber-soft">Price impact {quote.priceImpactPct.toFixed(2)}%</p> : null}
            {quote?.route?.length ? <p className="text-xs text-mist">Route: {quote.route.join(' → ')}</p> : null}
            {quote && !quote.ok ? <p className="text-sm text-coral">{quote.error}</p> : null}
          </div>
          {quote?.liquidity ? (
            <div>
              <LiquidityPill tier={quote.liquidity.tier} label={quote.liquidity.label} />
              <p className="mt-2 text-sm text-mist">{quote.liquidity.detail}</p>
            </div>
          ) : null}
          <p className="text-sm text-ivory">
            {slices > 1
              ? `Suggestion: split this sale into about ${slices} slices instead of one order.`
              : 'Depth looks comfortable for a single conversion of this slice.'}
          </p>
          {pools.length ? (
            <ul className="space-y-2 text-sm text-mist">
              {pools.slice(0, 3).map((pool) => (
                <li key={pool.name}>
                  {pool.name}: {formatUsd(pool.reserveUsd, 0)} depth · {formatUsd(pool.volume24h, 0)} 24h volume
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-mist">No Solana pool list returned for this mint. The badge above still uses CoinGecko volume or token depth.</p>
          )}
          <CgMark />
        </div>
      ) : null}
    </Dialog>
  )
}
