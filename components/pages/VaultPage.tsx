'use client'

import { useConnection, useWallet } from '@solana/wallet-adapter-react'
import { useWalletModal } from '@solana/wallet-adapter-react-ui'
import { motion } from 'framer-motion'
import { useMemo, useState } from 'react'
import { CgMark, Dialog, Field, LiquidityPill, PageHeader, Panel, PressButton } from '@/components/ui'
import { useVault } from '@/components/vault-context'
import { api } from '@/lib/client-api'
import { formatAmount, formatChange, formatPrice, formatSol, looksLikeAddress, solscanTx } from '@/lib/format'
import { requestDevnetAirdrop, sendAndConfirm, transferInstruction } from '@/lib/solana-client'
import { withdrawMemo } from '@/lib/messages'
import { memoInstruction } from '@/lib/solana-client'
import type { AssetCategory, AssetQuote, ProtectedAsset, PublicVault } from '@/lib/types'
import { CATEGORY_META } from '@/lib/types'

const TABS: Array<{ id: 'all' | AssetCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'stablecoin', label: 'Stablecoins' },
  { id: 'rwa', label: 'Tokenized Stocks' },
  { id: 'memecoin', label: 'Memecoins' },
  { id: 'nft', label: 'NFTs' },
]

interface Row extends AssetQuote {
  included: boolean
}

function toProtected(row: Row): ProtectedAsset {
  return {
    mint: row.mint,
    symbol: row.symbol,
    name: row.name,
    category: row.category,
    amount: row.amount,
    decimals: row.decimals,
    coinId: row.coinId,
    nftId: row.nftId,
    native: row.native,
  }
}

export function VaultPage() {
  const { publicKey, sendTransaction, connected } = useWallet()
  const { connection } = useConnection()
  const { setVisible } = useWalletModal()
  const { market, vault, ensureVault, save, applyVault, busy, setBanner } = useVault()
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('all')
  const [mode, setMode] = useState<'catalog' | 'wallet'>('catalog')
  const [address, setAddress] = useState('')
  const [cluster, setCluster] = useState<'mainnet' | 'devnet'>('mainnet')
  const [rows, setRows] = useState<Row[]>([])
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(false)
  const [lockOpen, setLockOpen] = useState(false)
  const [step, setStep] = useState(0)
  const [solAmount, setSolAmount] = useState('0.05')
  const [tx, setTx] = useState('')
  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [working, setWorking] = useState(false)

  const shown = useMemo(() => {
    const source = rows.length ? rows : market.map((asset) => ({ ...asset, included: false, amount: asset.category === 'nft' ? 1 : 0 }))
    return source.filter((asset) => tab === 'all' || asset.category === tab)
  }, [market, rows, tab])

  function updateRow(mint: string, patch: Partial<Row>) {
    setRows((current) => {
      const base = current.length ? current : market.map((asset) => ({ ...asset, included: false, amount: asset.category === 'nft' ? 1 : 0 }))
      return base.map((row) => (row.mint === mint ? { ...row, ...patch } : row))
    })
  }

  async function inspect(target: string, net: 'mainnet' | 'devnet') {
    setLoading(true)
    setNote('')
    try {
      const data = await api<{ assets: AssetQuote[]; notes: string[]; source: string }>(
        `/api/coingecko/wallet?address=${target}&cluster=${net}`,
      )
      setRows(data.assets.map((asset) => ({ ...asset, included: (asset.valueUsd ?? 0) > 1 || asset.native === true })))
      setMode('wallet')
      setNote(data.notes[0] || `Read via ${data.source === 'coingecko' ? 'CoinGecko onchain balances' : 'Solana RPC'}, priced by CoinGecko.`)
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Could not read that wallet.')
    } finally {
      setLoading(false)
    }
  }

  async function airdrop() {
    if (!publicKey) {
      setVisible(true)
      return
    }
    setWorking(true)
    try {
      const signature = await requestDevnetAirdrop(connection, publicKey)
      setBanner(`Devnet airdrop submitted. ${signature.slice(0, 8)}…`)
      await inspect(publicKey.toBase58(), 'devnet')
    } catch (error) {
      setNote(error instanceof Error ? `${error.message} Faucets rate-limit. Try https://faucet.solana.com` : 'Airdrop failed.')
    } finally {
      setWorking(false)
    }
  }

  const selected = (rows.length ? rows : []).filter((row) => row.included && row.amount > 0)

  async function lock() {
    if (!publicKey || !connected) {
      setVisible(true)
      return
    }
    const amount = Number(solAmount)
    if (!Number.isFinite(amount) || amount < 0.01) {
      setNote('Deposit at least 0.01 Devnet SOL so a claim can pay its fee.')
      return
    }
    setWorking(true)
    setNote('')
    try {
      const current = await ensureVault()
      const manifest = selected.length ? selected.map(toProtected) : current.protectedAssets
      await save({ protectedAssets: manifest })
      const signature = await sendAndConfirm(connection, sendTransaction, [
        transferInstruction(publicKey, current.vaultPubkey, Math.round(amount * 1_000_000_000)),
      ])
      const updated = await api<{ vault: PublicVault }>(`/api/vaults/${current.id}/deposit`, {
        method: 'POST',
        body: JSON.stringify({ ownerWallet: publicKey.toBase58(), signature }),
      })
      applyVault(updated.vault)
      setTx(signature)
      setStep(3)
      setBanner('Devnet SOL is in the vault. Solscan has the transaction.')
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'The deposit was not confirmed.')
    } finally {
      setWorking(false)
    }
  }

  async function withdraw() {
    if (!publicKey || !vault) {
      setVisible(true)
      return
    }
    setWorking(true)
    try {
      const signature = await sendAndConfirm(connection, sendTransaction, [
        memoInstruction(publicKey, withdrawMemo(vault.id)),
      ])
      const updated = await api<{ vault: PublicVault }>(`/api/vaults/${vault.id}/withdraw`, {
        method: 'POST',
        body: JSON.stringify({ ownerWallet: publicKey.toBase58(), signature }),
      })
      applyVault(updated.vault)
      const transfer = updated.vault.withdrawals[0]?.signature
      setTx(transfer || signature)
      setBanner('Escrow SOL was returned to your wallet.')
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Withdraw failed.')
    } finally {
      setWorking(false)
    }
  }

  return (
    <div>
      <PageHeader
        kicker="Vault & assets"
        title="Choose what"
        accent="stays in the family."
        lede="Inspect any Solana wallet for a live CoinGecko valuation, or fund a Devnet escrow you can withdraw until the vault becomes claimable."
        action={
          <div className="flex flex-wrap gap-2">
            <PressButton tone="ghost" onClick={airdrop} disabled={working}>
              Airdrop 1 SOL
            </PressButton>
            <PressButton
              onClick={() => {
                setStep(0)
                setLockOpen(true)
              }}
            >
              Lock into vault
            </PressButton>
          </div>
        }
      />

      <Panel className="mb-4 p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
          <Field label="Public wallet to inspect" value={address} onChange={setAddress} placeholder="Mainnet address, or your Devnet wallet" />
          <label className="text-sm">
            <span className="mb-1.5 block text-[11px] uppercase tracking-[0.16em] text-mist">Cluster</span>
            <select
              value={cluster}
              onChange={(event) => setCluster(event.target.value as 'mainnet' | 'devnet')}
              className="w-full rounded-2xl border border-line bg-obsidian/50 px-3 py-2.5"
            >
              <option value="mainnet">Mainnet valuation</option>
              <option value="devnet">Devnet balances</option>
            </select>
          </label>
          <div className="flex items-end gap-2">
            <PressButton
              tone="ghost"
              disabled={loading || !looksLikeAddress(address)}
              onClick={() => inspect(address.trim(), cluster)}
            >
              {loading ? 'Reading…' : 'Inspect'}
            </PressButton>
            <PressButton
              tone="ghost"
              disabled={!publicKey || loading}
              onClick={() => publicKey && inspect(publicKey.toBase58(), 'devnet')}
            >
              My wallet
            </PressButton>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-mist">{note || 'Catalog prices are live. Toggle a row and set an amount to put it on the estate manifest.'}</p>
          <CgMark />
        </div>
        {vault ? (
          <p className="mt-2 text-sm text-jade">
            Escrow {formatSol(vault.escrowLamports)} · {vault.vaultPubkey.slice(0, 6)}…{' '}
            <button type="button" className="underline" onClick={() => setWithdrawOpen(true)}>
              Withdraw
            </button>
          </p>
        ) : null}
      </Panel>

      <div className="mb-4 flex gap-2 overflow-auto">
        {TABS.map((item) => (
          <button key={item.id} type="button" onClick={() => setTab(item.id)} className="relative rounded-full px-4 py-2 text-sm text-mist">
            {tab === item.id ? (
              <motion.span layoutId="asset-tab" className="absolute inset-0 rounded-full bg-emerald" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />
            ) : null}
            <span className={tab === item.id ? 'relative text-ivory' : 'relative'}>{item.label}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-3">
        {shown.map((asset) => (
          <article key={asset.mint} className="grid items-center gap-3 rounded-3xl border border-line bg-panel/80 p-4 md:grid-cols-[auto_1.4fr_0.8fr_0.8fr_auto]">
            <button
              type="button"
              aria-pressed={asset.included}
              onClick={() => updateRow(asset.mint, { included: !asset.included, amount: asset.amount || (asset.category === 'nft' ? 1 : 1) })}
              className={`h-5 w-5 rounded-md border ${asset.included ? 'border-emerald bg-emerald' : 'border-line'}`}
            />
            <div>
              <p className="text-ivory">{asset.name}</p>
              <p className="text-xs text-mist">
                {asset.symbol} · {CATEGORY_META[asset.category].label}
                {asset.native ? ' · Native' : ''}
              </p>
            </div>
            <div>
              <p className="tabular text-sm text-ivory">{formatPrice(asset.priceUsd)}</p>
              <p className={asset.change24h != null && asset.change24h < 0 ? 'text-xs text-coral' : 'text-xs text-jade'}>{formatChange(asset.change24h)} 24h</p>
            </div>
            <div>
              <label className="text-[11px] uppercase tracking-[0.14em] text-mist">Amount</label>
              <input
                inputMode="decimal"
                value={asset.amount}
                onChange={(event) => updateRow(asset.mint, { amount: Number(event.target.value), included: true })}
                className="mt-1 w-full rounded-xl border border-line bg-obsidian/40 px-2 py-1.5 tabular text-sm"
              />
              <p className="text-xs text-mist">
                {asset.priceUsd != null && asset.amount > 0 ? `${formatAmount(asset.priceUsd * asset.amount)} USD` : 'Set an amount'}
              </p>
            </div>
            <LiquidityPill tier={asset.liquidity.tier} label={asset.liquidity.label} />
          </article>
        ))}
        {!shown.length ? <p className="text-sm text-mist">No assets in this filter yet.</p> : null}
      </div>

      <Dialog open={lockOpen} title={step === 3 ? 'Locked' : 'Lock into the vault'} onClose={() => setLockOpen(false)}>
        {step === 0 ? (
          <div className="space-y-4">
            <p className="text-sm text-mist">
              The manifest is the CoinGecko-valued list heirs will read. The Devnet transfer is the SOL they can actually claim. Both are recorded.
            </p>
            <ul className="space-y-2 text-sm">
              {(selected.length ? selected : []).map((asset) => (
                <li key={asset.mint} className="flex justify-between gap-3 text-ivory">
                  <span>{asset.symbol}</span>
                  <span className="tabular text-mist">{formatAmount(asset.amount)}</span>
                </li>
              ))}
              {!selected.length ? <li className="text-mist">No rows selected. You can still deposit SOL, then add assets later.</li> : null}
            </ul>
            <PressButton onClick={() => setStep(1)}>Continue</PressButton>
          </div>
        ) : null}
        {step === 1 ? (
          <div className="space-y-4">
            <Field label="Devnet SOL to deposit" value={solAmount} onChange={setSolAmount} />
            <p className="text-sm text-mist">You will approve a normal Solana transfer in your wallet popup. Minimum 0.01 SOL.</p>
            <div className="flex gap-2">
              <PressButton tone="ghost" onClick={() => setStep(0)}>Back</PressButton>
              <PressButton onClick={() => setStep(2)}>Review signature</PressButton>
            </div>
          </div>
        ) : null}
        {step === 2 ? (
          <div className="space-y-4">
            <p className="text-sm text-ivory">
              Sign a transfer of <strong>{solAmount} SOL</strong> to the vault escrow. This also counts as a heartbeat.
            </p>
            <PressButton disabled={working || busy} onClick={() => void lock()}>
              {working ? 'Waiting for signature…' : connected ? 'Sign deposit' : 'Connect wallet'}
            </PressButton>
          </div>
        ) : null}
        {step === 3 && tx ? (
          <div className="space-y-3">
            <p className="text-sm text-mist">The deposit is confirmed on Devnet. This signature is real.</p>
            <a className="text-sm text-jade" href={solscanTx(tx)} target="_blank" rel="noreferrer">
              View on Solscan
            </a>
          </div>
        ) : null}
      </Dialog>

      <Dialog open={withdrawOpen} title="Withdraw escrow" onClose={() => setWithdrawOpen(false)}>
        <div className="space-y-4">
          <p className="text-sm text-mist">
            Available while the vault is Active or in its grace window. You sign a memo, then the escrow returns the SOL. Once the vault is claimable, only heirs can take shares.
          </p>
          <p className="text-ivory">{vault ? formatSol(vault.escrowLamports) : 'No vault yet'}</p>
          <PressButton disabled={working || !vault} onClick={() => void withdraw()}>
            {working ? 'Signing…' : 'Sign and withdraw'}
          </PressButton>
          {tx && withdrawOpen ? (
            <a className="block text-sm text-jade" href={solscanTx(tx)} target="_blank" rel="noreferrer">
              Withdrawal on Solscan
            </a>
          ) : null}
        </div>
      </Dialog>
    </div>
  )
}
