'use client'

import { useWallet } from '@solana/wallet-adapter-react'
import { useWalletModal } from '@solana/wallet-adapter-react-ui'
import { motion } from 'framer-motion'
import { HeartPulse, Landmark, LockKeyhole, ScrollText, UserRound, Users } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { useVault } from '@/components/vault-context'
import { cn, shortAddress } from '@/lib/format'

const NAV = [
  { href: '/', label: 'Overview', icon: Landmark },
  { href: '/vault', label: 'Vault', icon: LockKeyhole },
  { href: '/beneficiaries', label: 'Heirs', icon: Users },
  { href: '/checkin', label: 'Heartbeat', icon: HeartPulse },
  { href: '/claim', label: 'Claim', icon: ScrollText },
  { href: '/profile', label: 'Profile', icon: UserRound },
]

function active(pathname: string, href: string) {
  if (href === '/') return pathname === '/'
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const { publicKey, connected, connecting, disconnect } = useWallet()
  const { setVisible } = useWalletModal()
  const { error, banner, clearError, setBanner, vault } = useVault()
  const mobile = NAV.filter((item) => item.href !== '/profile')

  return (
    <div className="relative z-10 min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[248px] flex-col border-r border-line bg-obsidian/80 px-4 py-5 backdrop-blur-md md:flex">
        <Link href="/" className="px-2">
          <p className="text-[11px] uppercase tracking-[0.28em] text-amber">Estate vault</p>
          <p className="mt-1 font-serif text-[1.7rem] leading-none text-ivory">
            Next of Kin
          </p>
        </Link>
        <nav className="mt-8 flex flex-1 flex-col gap-1">
          {NAV.map((item) => {
            const on = active(pathname, item.href)
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn('relative flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm', on ? 'text-ivory' : 'text-mist hover:text-ivory')}
              >
                {on ? (
                  <motion.span layoutId="desk-nav" className="absolute inset-0 rounded-2xl border border-emerald/30 bg-emerald/15" transition={{ type: 'spring', stiffness: 380, damping: 34 }} />
                ) : null}
                <Icon className="relative z-10 h-4 w-4" />
                <span className="relative z-10">{item.label}</span>
              </Link>
            )
          })}
        </nav>
        <div className="rounded-2xl border border-line bg-panel p-3">
          <p className="text-[11px] uppercase tracking-[0.16em] text-mist">Devnet</p>
          {connected && publicKey ? (
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="font-medium text-ivory">{shortAddress(publicKey.toBase58(), 4, 4)}</p>
              <button type="button" onClick={() => disconnect()} className="text-xs text-jade">
                Disconnect
              </button>
            </div>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setVisible(true)}
              className="mt-2 w-full rounded-full bg-emerald px-3 py-2 text-sm text-ivory"
            >
              {connecting ? 'Connecting…' : 'Connect wallet'}
            </motion.button>
          )}
          {vault?.demoMode ? <p className="mt-2 text-xs text-amber">2-minute demo is running</p> : null}
        </div>
      </aside>

      <div className="flex h-dvh flex-col md:block md:h-auto md:min-h-screen md:pl-[248px]">
        <div className="z-20 flex shrink-0 items-center justify-between border-b border-line/80 bg-obsidian/80 px-4 py-3 backdrop-blur md:hidden">
          <Link href="/" className="font-serif text-xl text-ivory">
            Next of Kin
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/profile" className="rounded-full border border-line p-2 text-ivory" aria-label="Profile">
              <UserRound className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={() => (connected ? disconnect() : setVisible(true))}
              className="rounded-full bg-emerald px-3 py-1.5 text-xs text-ivory"
            >
              {connected && publicKey ? shortAddress(publicKey.toBase58()) : 'Connect'}
            </button>
          </div>
        </div>

        <main className="mx-auto w-full max-w-[1120px] min-h-0 flex-1 overflow-y-auto px-4 py-6 md:overflow-visible md:px-8 md:py-8">
          {banner ? (
            <button type="button" onClick={() => setBanner(null)} className="mb-4 w-full rounded-2xl border border-amber/40 bg-amber/10 px-4 py-3 text-left text-sm text-amber-soft">
              {banner}
            </button>
          ) : null}
          {error ? (
            <button type="button" onClick={clearError} className="mb-4 w-full rounded-2xl border border-coral/40 bg-coral/10 px-4 py-3 text-left text-sm text-[#f0b2a4]">
              {error}
            </button>
          ) : null}
          {children}
        </main>
        <nav className="shrink-0 border-t border-line bg-obsidian/95 px-2 py-2 md:hidden">
        <ul className="grid grid-cols-5 gap-1">
          {mobile.map((item) => {
            const on = active(pathname, item.href)
            const Icon = item.icon
            return (
              <li key={item.href}>
                <Link href={item.href} className="relative flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[10px] text-mist">
                  {on ? <motion.span layoutId="mob-nav" className="absolute inset-0 rounded-2xl bg-emerald/15" /> : null}
                  <Icon className={cn('relative z-10 h-4 w-4', on && 'text-jade')} />
                  <span className={cn('relative z-10', on && 'text-ivory')}>{item.label}</span>
                </Link>
              </li>
            )
          })}
        </ul>
        </nav>
      </div>
    </div>
  )
}
