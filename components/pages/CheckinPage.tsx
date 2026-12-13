'use client'

import { useConnection, useWallet } from '@solana/wallet-adapter-react'
import { useWalletModal } from '@solana/wallet-adapter-react-ui'
import { motion } from 'framer-motion'
import { useState } from 'react'
import { Dialog, PageHeader, Panel, PressButton } from '@/components/ui'
import { useVault } from '@/components/vault-context'
import { useNow } from '@/components/use-now'
import { api } from '@/lib/client-api'
import { formatDuration, formatWhen, solscanTx } from '@/lib/format'
import { checkInMemo } from '@/lib/messages'
import { PHASE_COPY, phaseSnapshot } from '@/lib/phase'
import { memoInstruction, sendAndConfirm } from '@/lib/solana-client'
import type { EmailLog, Phase, PublicVault } from '@/lib/types'

const STAGES: Phase[] = ['active', 'warning', 'triggered']

export function CheckinPage() {
  const now = useNow(250)
  const { vault, applyVault, busy, setBanner } = useVault()
  const { publicKey, sendTransaction, connected } = useWallet()
  const { connection } = useConnection()
  const { setVisible } = useWalletModal()
  const [working, setWorking] = useState(false)
  const [preview, setPreview] = useState<EmailLog | null>(null)
  const phase = vault ? phaseSnapshot(vault, now) : null

  async function checkIn() {
    if (!publicKey || !vault) {
      setVisible(true)
      return
    }
    setWorking(true)
    try {
      const signature = await sendAndConfirm(connection, sendTransaction, [memoInstruction(publicKey, checkInMemo(vault.id))])
      const updated = await api<{ vault: PublicVault }>(`/api/vaults/${vault.id}/checkin`, {
        method: 'POST',
        body: JSON.stringify({ ownerWallet: publicKey.toBase58(), signature }),
      })
      applyVault(updated.vault)
      setBanner('Clock reset. The memo transaction is on Solscan Devnet.')
    } catch (error) {
      setBanner(error instanceof Error ? error.message : 'Check-in failed.')
    } finally {
      setWorking(false)
    }
  }

  async function dispatch(kind: 'warning' | 'claim') {
    if (!vault) return
    setWorking(true)
    try {
      const updated = await api<{ vault: PublicVault }>(`/api/vaults/${vault.id}/emails`, {
        method: 'POST',
        body: JSON.stringify({ kind }),
      })
      applyVault(updated.vault)
      const latest = updated.vault.emails.find((email) => email.kind === kind)
      if (latest) setPreview(latest)
      setBanner(latest?.status === 'sent' ? 'Email sent through Resend.' : 'Preview ready. Set RESEND_API_KEY to deliver it.')
    } catch (error) {
      setBanner(error instanceof Error ? error.message : 'Could not prepare email.')
    } finally {
      setWorking(false)
    }
  }

  return (
    <div>
      <PageHeader
        kicker="Heartbeat & distribution"
        title="Proof of life,"
        accent="then the handoff."
        lede="Active, grace window, claimable. A Devnet memo signed by your wallet resets the clock. When time runs out, every heir gets a plain-English email."
      />

      <div className="mb-4 grid gap-3 md:grid-cols-3">
        {STAGES.map((stage, index) => {
          const on = phase?.phase === stage
          return (
            <button key={stage} type="button" className="relative overflow-hidden rounded-3xl border border-line bg-panel p-4 text-left">
              {on ? (
                <motion.span layoutId="phase-stage" className="absolute inset-0 border border-emerald/40 bg-emerald/10" transition={{ type: 'spring', stiffness: 320, damping: 30 }} />
              ) : null}
              <div className="relative">
                <p className="text-[11px] uppercase tracking-[0.16em] text-amber">Stage {index + 1}</p>
                <p className="mt-2 font-serif text-2xl text-ivory">{PHASE_COPY[stage].label}</p>
                <p className="mt-2 text-sm text-mist">{PHASE_COPY[stage].lede}</p>
              </div>
            </button>
          )
        })}
      </div>

      <Panel className="mb-4 p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-mist">{vault?.demoMode ? 'Demo countdown' : 'Inactivity countdown'}</p>
            <p className="mt-2 font-serif text-6xl leading-none text-ivory tabular">
              {phase ? formatDuration(phase.remainingMs, Boolean(vault?.demoMode)) : '—'}
            </p>
            <p className="mt-3 max-w-lg text-sm text-mist">
              {vault
                ? 'Outgoing Devnet transactions from the owner also reset this clock. The check-in below is a Memo transaction, not a simulated hash.'
                : 'Open a vault from Heirs or the asset page first. The button will ask for your wallet.'}
            </p>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            whileHover={{ y: -2 }}
            disabled={working || busy || !vault}
            onClick={() => (connected ? void checkIn() : setVisible(true))}
            className="rounded-full bg-emerald px-6 py-4 text-base text-ivory disabled:opacity-50"
          >
            {working ? 'Waiting for wallet…' : 'Check in & reset clock'}
          </motion.button>
        </div>
        {vault?.checkIns[0] ? (
          <a className="mt-4 inline-block text-sm text-jade" href={solscanTx(vault.checkIns[0].signature)} target="_blank" rel="noreferrer">
            Latest check-in on Solscan
          </a>
        ) : null}
      </Panel>

      <Panel className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl">Email dispatch</h2>
            <p className="mt-1 text-sm text-mist">Previews render even without Resend. A configured API key sends them.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <PressButton tone="amber" disabled={!vault || working} onClick={() => void dispatch('warning')}>
              Send owner warning
            </PressButton>
            <PressButton disabled={!vault || working} onClick={() => void dispatch('claim')}>
              Send heir notices
            </PressButton>
          </div>
        </div>
        <ul className="mt-4 space-y-2">
          {(vault?.emails ?? []).map((email) => (
            <li key={email.id}>
              <button type="button" onClick={() => setPreview(email)} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line px-3 py-3 text-left hover:border-jade/40">
                <span>
                  <span className="block text-sm text-ivory">{email.subject}</span>
                  <span className="text-xs text-mist">
                    {email.kind === 'warning' ? 'Owner warning' : email.beneficiaryName || 'Heir notice'} · {email.to} · {formatWhen(email.at)}
                  </span>
                </span>
                <span className={email.status === 'sent' ? 'text-xs text-jade' : email.status === 'failed' ? 'text-xs text-coral' : 'text-xs text-amber'}>
                  {email.status}
                </span>
              </button>
            </li>
          ))}
          {!vault?.emails.length ? <li className="text-sm text-mist">No messages yet. Dispatch one, or let the demo clock cross into the grace window.</li> : null}
        </ul>
      </Panel>

      <Dialog open={Boolean(preview)} title={preview?.subject || 'Email'} onClose={() => setPreview(null)}>
        {preview ? (
          <div className="space-y-3">
            <p className="text-xs uppercase tracking-[0.16em] text-mist">
              To {preview.to} · {preview.status}
              {preview.error ? ` · ${preview.error}` : ''}
            </p>
            <iframe title="Email preview" sandbox="" srcDoc={preview.html} className="h-[480px] w-full rounded-2xl bg-white" />
          </div>
        ) : null}
      </Dialog>
    </div>
  )
}
