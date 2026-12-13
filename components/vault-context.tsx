'use client'

import { useWallet } from '@solana/wallet-adapter-react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { api } from '@/lib/client-api'
import { sumQuotes } from '@/lib/format'
import type { AssetQuote, PublicVault, VaultPatch } from '@/lib/types'

interface VaultContextValue {
  vault: PublicVault | null
  loading: boolean
  busy: boolean
  error: string | null
  banner: string | null
  market: AssetQuote[]
  estate: AssetQuote[]
  estateTotal: number
  estateChange: number | null
  setBanner: (value: string | null) => void
  clearError: () => void
  refresh: () => Promise<void>
  ensureVault: () => Promise<PublicVault>
  save: (patch: VaultPatch) => Promise<PublicVault>
  applyVault: (vault: PublicVault) => void
}

const VaultContext = createContext<VaultContextValue | null>(null)

export function VaultProvider({ children }: { children: ReactNode }) {
  const { publicKey } = useWallet()
  const owner = publicKey?.toBase58() ?? ''
  const [vault, setVault] = useState<PublicVault | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [banner, setBanner] = useState<string | null>(null)
  const [market, setMarket] = useState<AssetQuote[]>([])
  const [estate, setEstate] = useState<AssetQuote[]>([])
  const tickLock = useRef(false)

  const refresh = useCallback(async () => {
    if (!owner) return
    setLoading(true)
    try {
      const data = await api<{ vault: PublicVault | null }>(`/api/vaults?owner=${owner}`)
      setVault(data.vault)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the vault.')
    } finally {
      setLoading(false)
    }
  }, [owner])

  useEffect(() => {
    if (!owner) return
    const timer = window.setTimeout(() => {
      void refresh()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [owner, refresh])

  useEffect(() => {
    let cancelled = false
    const load = () => {
      api<{ assets: AssetQuote[] }>('/api/coingecko/catalog')
        .then((data) => {
          if (!cancelled) setMarket(data.assets)
        })
        .catch(() => undefined)
    }
    load()
    const timer = window.setInterval(load, 60_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  const assetKey = vault?.protectedAssets.map((asset) => `${asset.mint}:${asset.amount}`).join('|') ?? ''
  const assetsRef = useRef(vault?.protectedAssets ?? [])
  assetsRef.current = vault?.protectedAssets ?? []

  useEffect(() => {
    const assets = assetsRef.current
    if (!assets.length) {
      setEstate([])
      return
    }
    let cancelled = false
    api<{ quotes: AssetQuote[] }>('/api/coingecko/value', {
      method: 'POST',
      body: JSON.stringify({ assets }),
    })
      .then((data) => {
        if (!cancelled) setEstate(data.quotes)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [assetKey])

  useEffect(() => {
    if (!vault) return
    const interval = vault.demoMode ? 4000 : 20000
    const timer = window.setInterval(async () => {
      if (tickLock.current || document.hidden) return
      tickLock.current = true
      try {
        const data = await api<{ vault: PublicVault }>(`/api/vaults/${vault.id}/tick`, { method: 'POST' })
        setVault(data.vault)
      } catch {
        // The countdown still runs locally if a tick fails.
      } finally {
        tickLock.current = false
      }
    }, interval)
    return () => window.clearInterval(timer)
  }, [vault])

  const ensureVault = useCallback(async () => {
    if (!owner) throw new Error('Connect a wallet on this page. Approval stays in a popup.')
    setBusy(true)
    setError(null)
    try {
      const existing = await api<{ vault: PublicVault | null }>(`/api/vaults?owner=${owner}`)
      if (existing.vault) {
        setVault(existing.vault)
        return existing.vault
      }
      const created = await api<{ vault: PublicVault }>('/api/vaults', {
        method: 'POST',
        body: JSON.stringify({ ownerWallet: owner, inactivityWeeks: 12 }),
      })
      setVault(created.vault)
      return created.vault
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not open a vault.'
      setError(message)
      throw new Error(message)
    } finally {
      setBusy(false)
    }
  }, [owner])

  const save = useCallback(
    async (patch: VaultPatch) => {
      if (!owner) throw new Error('Connect the owner wallet first.')
      setBusy(true)
      setError(null)
      try {
        const current = vault ?? (await ensureVault())
        const updated = await api<{ vault: PublicVault }>(`/api/vaults/${current.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ ownerWallet: owner, ...patch }),
        })
        setVault(updated.vault)
        return updated.vault
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : 'Could not save.'
        setError(message)
        throw new Error(message)
      } finally {
        setBusy(false)
      }
    },
    [ensureVault, owner, vault],
  )

  const totals = useMemo(() => sumQuotes(estate), [estate])

  const value = useMemo<VaultContextValue>(
    () => ({
      vault,
      loading,
      busy,
      error,
      banner,
      market,
      estate,
      estateTotal: totals.total,
      estateChange: totals.change24h,
      setBanner,
      clearError: () => setError(null),
      refresh,
      ensureVault,
      save,
      applyVault: setVault,
    }),
    [vault, loading, busy, error, banner, market, estate, totals.total, totals.change24h, refresh, ensureVault, save],
  )

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>
}

export function useVault() {
  const context = useContext(VaultContext)
  if (!context) throw new Error('useVault must be used inside VaultProvider')
  return context
}
