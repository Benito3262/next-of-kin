'use client'

import { useConnection, useWallet } from '@solana/wallet-adapter-react'
import { useWalletModal } from '@solana/wallet-adapter-react-ui'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { CgMark, Field, PageHeader, Panel, PressButton } from '@/components/ui'
import { useVault } from '@/components/vault-context'
import { api } from '@/lib/client-api'
import { shortAddress, solscanAccount } from '@/lib/format'
import { requestDevnetAirdrop } from '@/lib/solana-client'
import type { Beneficiary } from '@/lib/types'

interface Health {
  ok: boolean
  tier: string
  hasKey: boolean
  latencyMs: number
  solPrice: number | null
  onchain: boolean
  onchainReserveUsd: number | null
  nft: boolean
  nftFloorUsd: number | null
  poweredBy: string
}

export function ProfilePage() {
  const router = useRouter()
  const { publicKey, connected, disconnect } = useWallet()
  const { connection } = useConnection()
  const { setVisible } = useWalletModal()
  const { vault, save, busy, setBanner } = useVault()
  const [name, setName] = useState(vault?.ownerName || '')
  const [email, setEmail] = useState(vault?.ownerEmail || '')
  const [warning, setWarning] = useState(vault?.alerts.warning ?? true)
  const [claimAlerts, setClaimAlerts] = useState(vault?.alerts.claim ?? true)
  const [heartbeat, setHeartbeat] = useState(vault?.activityHeartbeat ?? true)
  const [health, setHealth] = useState<Health | null>(null)
  const [checking, setChecking] = useState(false)
  const [heirName, setHeirName] = useState('Alex Rivera')
  const hydrated = useRef<string | null>(null)

  useEffect(() => {
    if (!vault || hydrated.current === vault.id) return
    hydrated.current = vault.id
    setName(vault.ownerName)
    setEmail(vault.ownerEmail)
    setWarning(vault.alerts.warning)
    setClaimAlerts(vault.alerts.claim)
    setHeartbeat(vault.activityHeartbeat)
  }, [vault])

  async function check() {
    setChecking(true)
    try {
      setHealth(await api<Health>('/api/coingecko/health'))
    } catch (error) {
      setBanner(error instanceof Error ? error.message : 'CoinGecko health check failed.')
    } finally {
      setChecking(false)
    }
  }

  async function saveProfile() {
    await save({
      ownerName: name || vault?.ownerName,
      ownerEmail: email,
      alerts: { warning, claim: claimAlerts },
      activityHeartbeat: heartbeat,
    })
    setBanner('Profile saved.')
  }

  async function launchDemo() {
    if (!publicKey) {
      setVisible(true)
      return
    }
    const self: Beneficiary = {
      id: 'heir_demo_self',
      name: heirName || 'You',
      relationship: 'Child',
      wallet: publicKey.toBase58(),
      email: email || 'heir@example.com',
      sharePercent: 100,
    }
    const beneficiaries = vault?.beneficiaries.length ? vault.beneficiaries : [self]
    await save({
      ownerName: name || 'Estate owner',
      ownerEmail: email,
      demoMode: true,
      resetClock: true,
      alerts: { warning: true, claim: true },
      beneficiaries,
    })
    setBanner('Demo clock started. Lock a little Devnet SOL, then watch Heartbeat.')
    router.push('/vault')
  }

  async function airdrop() {
    if (!publicKey) {
      setVisible(true)
      return
    }
    try {
      const signature = await requestDevnetAirdrop(connection, publicKey)
      setBanner(`Airdrop signature ${signature.slice(0, 12)}… confirmed on Devnet.`)
    } catch (error) {
      setBanner(error instanceof Error ? error.message : 'Airdrop failed. Use faucet.solana.com if the public faucet is limiting.')
    }
  }

  return (
    <div>
      <PageHeader
        kicker="Profile & settings"
        title="The person"
        accent="who checks in."
        lede="Your wallet is the owner key. Emails, the demo clock, and the CoinGecko connection all live here."
        action={
          connected && publicKey ? (
            <PressButton tone="ghost" onClick={() => disconnect()}>
              Disconnect
            </PressButton>
          ) : (
            <PressButton onClick={() => setVisible(true)}>Connect wallet</PressButton>
          )
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="p-5">
          <h2 className="font-serif text-2xl">Wallet</h2>
          <p className="mt-2 text-sm text-mist">
            {publicKey ? shortAddress(publicKey.toBase58(), 6, 6) : 'No wallet connected. Phantom and Solflare open in a popup on this site.'}
          </p>
          {publicKey ? (
            <a className="mt-2 inline-block text-sm text-jade" href={solscanAccount(publicKey.toBase58())} target="_blank" rel="noreferrer">
              Owner on Solscan Devnet
            </a>
          ) : null}
          {vault ? (
            <p className="mt-3 break-all text-xs text-mist">
              Vault {vault.id}
              <br />
              Escrow {vault.vaultPubkey}
            </p>
          ) : null}
          <div className="mt-4">
            <PressButton tone="ghost" onClick={() => void airdrop()}>
              Request 1 Devnet SOL
            </PressButton>
          </div>
        </Panel>

        <Panel className="p-5">
          <h2 className="font-serif text-2xl">Alerts</h2>
          <div className="mt-4 space-y-3">
            <Field label="Name on the estate" value={name} onChange={setName} placeholder={vault?.ownerName || 'Your name'} />
            <Field label="Owner email" value={email} onChange={setEmail} placeholder="you@email.com" />
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-ivory">
            <input type="checkbox" checked={warning} onChange={(event) => setWarning(event.target.checked)} />
            Email me when the grace window opens
          </label>
          <label className="mt-2 flex items-center gap-2 text-sm text-ivory">
            <input type="checkbox" checked={claimAlerts} onChange={(event) => setClaimAlerts(event.target.checked)} />
            Email heirs when the vault becomes claimable
          </label>
          <label className="mt-2 flex items-center gap-2 text-sm text-ivory">
            <input type="checkbox" checked={heartbeat} onChange={(event) => setHeartbeat(event.target.checked)} />
            Treat outgoing Devnet transactions as a check-in
          </label>
          <div className="mt-4">
            <PressButton disabled={busy || !connected} onClick={() => void saveProfile()}>
              Save settings
            </PressButton>
          </div>
        </Panel>

        <Panel className="p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-serif text-2xl">CoinGecko</h2>
            <CgMark />
          </div>
          <p className="mt-2 text-sm text-mist">Server-side health check. The key never reaches the browser.</p>
          <PressButton tone="ghost" className="mt-4" disabled={checking} onClick={() => void check()}>
            {checking ? 'Checking…' : 'Run health check'}
          </PressButton>
          {health ? (
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-mist">Tier</dt>
                <dd className="text-ivory">{health.tier}{health.hasKey ? '' : ' · no key'}</dd>
              </div>
              <div>
                <dt className="text-mist">Latency</dt>
                <dd className="tabular text-ivory">{health.latencyMs} ms</dd>
              </div>
              <div>
                <dt className="text-mist">SOL price</dt>
                <dd className="text-ivory">{health.solPrice ? `$${health.solPrice.toFixed(2)}` : 'Unavailable'}</dd>
              </div>
              <div>
                <dt className="text-mist">Onchain depth</dt>
                <dd className="text-ivory">{health.onchain ? 'USDC pool reachable' : 'Unavailable on this tier'}</dd>
              </div>
              <div>
                <dt className="text-mist">NFT floor</dt>
                <dd className="text-ivory">{health.nftFloorUsd ? `Mad Lads $${health.nftFloorUsd.toFixed(0)}` : 'Unavailable'}</dd>
              </div>
              <div>
                <dt className="text-mist">Status</dt>
                <dd className={health.ok ? 'text-jade' : 'text-coral'}>{health.ok ? 'Prices live' : 'Prices down'}</dd>
              </div>
            </dl>
          ) : null}
        </Panel>

        <Panel className="border-amber/40 p-5">
          <p className="text-[11px] uppercase tracking-[0.18em] text-amber">Judge demo</p>
          <h2 className="mt-2 font-serif text-2xl">Two minutes, end to end.</h2>
          <p className="mt-2 text-sm text-mist">
            Starts the demo clock, keeps your heirs if you already saved them, and otherwise names the connected wallet as the sole heir so you can claim with the same wallet.
          </p>
          <div className="mt-4">
            <Field label="Heir name if none are saved" value={heirName} onChange={setHeirName} />
          </div>
          <PressButton tone="amber" className="mt-4" disabled={busy} onClick={() => void launchDemo()}>
            Launch 2-minute demo
          </PressButton>
        </Panel>
      </div>
    </div>
  )
}
