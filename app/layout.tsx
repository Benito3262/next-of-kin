import type { Metadata } from 'next'
import { Fraunces, Outfit } from 'next/font/google'
import { Providers } from '@/components/providers'
import { AppShell } from '@/components/shell/AppShell'
import './globals.css'

const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit', display: 'swap' })
const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-fraunces', display: 'swap' })

export const metadata: Metadata = {
  title: 'Next of Kin',
  description: 'A Solana estate vault that passes crypto to family, valued in dollars by the CoinGecko API.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${outfit.variable} ${fraunces.variable}`}>
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  )
}
