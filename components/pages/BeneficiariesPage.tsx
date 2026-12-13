'use client'

import { useWallet } from '@solana/wallet-adapter-react'
import { useWalletModal } from '@solana/wallet-adapter-react-ui'
import { motion } from 'framer-motion'
import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Field, PageHeader, Panel, PressButton } from '@/components/ui'
import { useVault } from '@/components/vault-context'
import { INACTIVITY_WEEKS, RELATIONSHIPS, type Beneficiary } from '@/lib/types'

const COLORS = ['#1f9d6a', '#e2a23a', '#8fd9b4', '#d4654a', '#f0d7a2', '#5f8f78']

function blank(wallet = '', share = 0): Beneficiary {
  return {
    id: `heir_${Math.random().toString(16).slice(2, 10)}`,
    name: '',
    relationship: 'Child',
    wallet,
    email: '',
    sharePercent: share,
  }
}

export function BeneficiariesPage() {
  const { publicKey } = useWallet()
  const { setVisible } = useWalletModal()
  const { vault, save, busy, setBanner } = useVault()
  const [heirs, setHeirs] = useState<Beneficiary[]>([blank('', 100)])
  const [email, setEmail] = useState('')
  const [name, setName] = useState('Estate owner')
  const [weeks, setWeeks] = useState<number>(12)
  const [demo, setDemo] = useState(false)
  const hydrated = useRef<string | null>(null)

  useEffect(() => {
    if (!vault || hydrated.current === vault.id) return
    hydrated.current = vault.id
    setEmail(vault.ownerEmail)
    setName(vault.ownerName)
    setWeeks(vault.inactivityWeeks)
    setDemo(vault.demoMode)
    if (vault.beneficiaries.length) setHeirs(vault.beneficiaries)
  }, [vault])

  const total = heirs.reduce((sum, heir) => sum + (Number(heir.sharePercent) || 0), 0)
  const remainder = Math.round((100 - total) * 100) / 100

  const bar = useMemo(
    () =>
      heirs.map((heir, index) => ({
        id: heir.id,
        width: Math.max(0, heir.sharePercent),
        color: COLORS[index % COLORS.length],
        name: heir.name || `Heir ${index + 1}`,
      })),
    [heirs],
  )

  function patchHeir(id: string, patch: Partial<Beneficiary>) {
    setHeirs((current) => current.map((heir) => (heir.id === id ? { ...heir, ...patch } : heir)))
  }

  function evenSplit() {
    if (!heirs.length) return
    const share = Math.floor((100 / heirs.length) * 100) / 100
    const last = Math.round((100 - share * (heirs.length - 1)) * 100) / 100
    setHeirs(heirs.map((heir, index) => ({ ...heir, sharePercent: index === heirs.length - 1 ? last : share })))
  }

  async function persist(extra?: { demoMode?: boolean; resetClock?: boolean }) {
    if (!publicKey) {
      setVisible(true)
      return
    }
    await save({
      ownerName: name,
      ownerEmail: email,
      inactivityWeeks: weeks,
      demoMode: extra?.demoMode ?? demo,
      resetClock: extra?.resetClock,
      beneficiaries: heirs,
    })
    setBanner(extra?.resetClock ? 'Demo clock is running. Two minutes, then the vault is claimable.' : 'Heirs and alerts saved.')
  }

  return (
    <div>
      <PageHeader
        kicker="Beneficiaries & alerts"
        title="Who should receive"
        accent="this."
        lede="Each person gets a name, a relationship, a Solana wallet, an email, and a percentage. The bar has to close at 100% before the vault will save them."
        action={
          <PressButton disabled={busy} onClick={() => void persist()}>
            {busy ? 'Saving…' : 'Save heirs'}
          </PressButton>
        }
      />

      <Panel className="mb-4 p-5">
        <div className="mb-3 flex items-center justify-between text-sm">
          <p className="text-mist">Allocation</p>
          <p className={Math.abs(total - 100) < 0.05 ? 'text-jade' : 'text-amber'}>
            {total.toFixed(2)}% assigned · {remainder.toFixed(2)}% left
          </p>
        </div>
        <div className="flex h-4 overflow-hidden rounded-full bg-obsidian">
          {bar.map((segment) => (
            <motion.div
              key={segment.id}
              animate={{ width: `${segment.width}%` }}
              transition={{ type: 'spring', stiffness: 220, damping: 26 }}
              style={{ background: segment.color }}
              title={`${segment.name} ${segment.width}%`}
            />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-3 text-xs text-mist">
          {bar.map((segment) => (
            <span key={segment.id} className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: segment.color }} />
              {segment.name} {segment.width}%
            </span>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <PressButton
            tone="ghost"
            onClick={() => setHeirs([...heirs, blank(publicKey?.toBase58() || '', Math.max(0, remainder))])}
          >
            <Plus className="h-4 w-4" /> Add heir
          </PressButton>
          <PressButton tone="ghost" onClick={evenSplit}>
            Even split
          </PressButton>
        </div>
      </Panel>

      <div className="grid gap-3">
        {heirs.map((heir, index) => (
          <Panel key={heir.id} className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-serif text-xl text-ivory">Heir {index + 1}</p>
              <button
                type="button"
                aria-label={`Remove ${heir.name || 'heir'}`}
                onClick={() => setHeirs(heirs.filter((item) => item.id !== heir.id))}
                className="rounded-full border border-line p-2 text-mist"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Name" value={heir.name} onChange={(value) => patchHeir(heir.id, { name: value })} placeholder="Alex Rivera" />
              <label className="block text-sm">
                <span className="mb-1.5 block text-[11px] uppercase tracking-[0.16em] text-mist">Relationship</span>
                <select
                  value={heir.relationship}
                  onChange={(event) => patchHeir(heir.id, { relationship: event.target.value })}
                  className="w-full rounded-2xl border border-line bg-obsidian/50 px-3 py-2.5"
                >
                  {RELATIONSHIPS.map((relationship) => (
                    <option key={relationship}>{relationship}</option>
                  ))}
                </select>
              </label>
              <Field label="Solana wallet" value={heir.wallet} onChange={(value) => patchHeir(heir.id, { wallet: value })} placeholder="Their wallet address" />
              <Field label="Email" value={heir.email} onChange={(value) => patchHeir(heir.id, { email: value })} placeholder="alex@family.com" />
              <Field
                label="Share %"
                type="number"
                value={String(heir.sharePercent)}
                onChange={(value) => patchHeir(heir.id, { sharePercent: Number(value) })}
              />
            </div>
          </Panel>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <Panel className="p-5">
          <h2 className="font-serif text-2xl">Inactivity period</h2>
          <p className="mt-2 text-sm text-mist">The grace window is the final 7 days of whichever period you pick. Demo mode replaces it with 2 minutes and a 30 second warning.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {INACTIVITY_WEEKS.map((option) => (
              <button key={option} type="button" onClick={() => setWeeks(option)} className="relative rounded-full px-4 py-2 text-sm text-mist">
                {weeks === option && !demo ? (
                  <motion.span layoutId="weeks" className="absolute inset-0 rounded-full border border-emerald/40 bg-emerald/20" />
                ) : null}
                <span className="relative">{option} weeks</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setDemo((value) => !value)}
            className={`mt-4 w-full rounded-3xl border px-4 py-4 text-left ${demo ? 'border-amber bg-amber/10' : 'border-line'}`}
          >
            <p className="text-sm text-amber">Judge demo · 2 minutes</p>
            <p className="mt-1 text-sm text-ivory">{demo ? 'On. Saving with the demo switch starts the short clock.' : 'Off. Turn it on to let a judge watch alert, then claim, live.'}</p>
          </button>
          <div className="mt-4 flex flex-wrap gap-2">
            <PressButton tone="amber" disabled={busy} onClick={() => void persist({ demoMode: true, resetClock: true })}>
              Start 2-minute demo
            </PressButton>
            <PressButton tone="ghost" disabled={busy || !demo} onClick={() => { setDemo(false); void persist({ demoMode: false, resetClock: true }) }}>
              Return to weeks
            </PressButton>
          </div>
        </Panel>
        <Panel className="p-5">
          <h2 className="font-serif text-2xl">Owner alerts</h2>
          <div className="mt-4 space-y-3">
            <Field label="Your name" value={name} onChange={setName} />
            <Field label="Your email" value={email} onChange={setEmail} placeholder="you@email.com" />
          </div>
          <p className="mt-3 text-sm text-mist">
            The grace-window email goes here. Heir emails use the addresses on their cards. If Resend is configured they send for real; the heartbeat page always shows the preview.
          </p>
          {vault ? <p className="mt-3 text-xs text-jade break-all">Claim link: /claim/{vault.id}</p> : <p className="mt-3 text-xs text-mist">Connect a wallet to open the vault record.</p>}
        </Panel>
      </div>
    </div>
  )
}
