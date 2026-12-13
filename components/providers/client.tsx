'use client'

import { Buffer } from 'buffer'
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react'
import { WalletModalProvider } from '@solana/wallet-adapter-react-ui'
import { PhantomWalletAdapter, SolflareWalletAdapter } from '@solana/wallet-adapter-wallets'
import { clusterApiUrl } from '@solana/web3.js'
import { useMemo, type ReactNode } from 'react'
import { VaultProvider } from '@/components/vault-context'
import '@solana/wallet-adapter-react-ui/styles.css'

if (typeof window !== 'undefined') {
  const target = window as Window & { Buffer?: typeof Buffer }
  target.Buffer = target.Buffer || Buffer
}

export default function ClientProviders({ children }: { children: ReactNode }) {
  const endpoint = useMemo(
    () => process.env.NEXT_PUBLIC_SOLANA_RPC_DEVNET || clusterApiUrl('devnet'),
    [],
  )
  const wallets = useMemo(() => [new PhantomWalletAdapter(), new SolflareWalletAdapter()], [])
  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>
          <VaultProvider>{children}</VaultProvider>
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  )
}
