'use client'

import dynamic from 'next/dynamic'
import type { ReactNode } from 'react'

const ClientProviders = dynamic(() => import('./client'), {
  ssr: false,
  loading: () => (
    <div className="grid min-h-screen place-items-center text-sm tracking-[0.18em] text-mist uppercase">
      Opening the vault
    </div>
  ),
})

export function Providers({ children }: { children: ReactNode }) {
  return <ClientProviders>{children}</ClientProviders>
}
