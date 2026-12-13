export type AssetCategory = 'stablecoin' | 'rwa' | 'memecoin' | 'nft'
export type LiquidityTier = 'instant' | 'liquid' | 'thin' | 'illiquid'
export type Phase = 'active' | 'warning' | 'triggered'

export interface Beneficiary {
  id: string
  name: string
  relationship: string
  wallet: string
  email: string
  sharePercent: number
}

export interface ProtectedAsset {
  mint: string
  symbol: string
  name: string
  category: AssetCategory
  amount: number
  decimals: number
  coinId?: string
  nftId?: string
  native?: boolean
}

export interface LiquidityBadge {
  tier: LiquidityTier
  label: string
  detail: string
  source: 'depth' | 'volume' | 'stable' | 'nft'
}

export interface AssetQuote extends ProtectedAsset {
  priceUsd: number | null
  change24h: number | null
  valueUsd: number | null
  volume24h: number | null
  reserveUsd: number | null
  liquidity: LiquidityBadge
}

export interface TxRef {
  signature: string
  lamports: number
  at: number
  authSignature?: string
}

export interface ClaimRef {
  wallet: string
  name: string
  signature: string
  lamports: number
  sharePercent: number
  at: number
}

export interface EmailLog {
  id: string
  kind: 'warning' | 'claim'
  to: string
  subject: string
  html: string
  status: 'preview' | 'sent' | 'failed'
  error?: string
  at: number
  beneficiaryName?: string
}

export interface ActivityEvent {
  id: string
  type: 'created' | 'deposit' | 'withdraw' | 'checkin' | 'claim' | 'email' | 'clock' | 'edit'
  message: string
  at: number
  signature?: string
}

export interface VaultAlerts {
  warning: boolean
  claim: boolean
}

export interface VaultRecord {
  id: string
  ownerWallet: string
  ownerName: string
  ownerEmail: string
  inactivityWeeks: number
  demoMode: boolean
  lastCheckIn: number
  createdAt: number
  vaultPubkey: string
  vaultSecret: number[]
  beneficiaries: Beneficiary[]
  protectedAssets: ProtectedAsset[]
  alerts: VaultAlerts
  activityHeartbeat: boolean
  warningEmailForCheckIn: number | null
  claimEmailForCheckIn: number | null
  deposits: TxRef[]
  withdrawals: TxRef[]
  checkIns: TxRef[]
  claims: ClaimRef[]
  emails: EmailLog[]
  events: ActivityEvent[]
}

export interface PublicVault extends Omit<VaultRecord, 'vaultSecret'> {
  escrowLamports: number
}

export interface VaultPatch {
  ownerName?: string
  ownerEmail?: string
  inactivityWeeks?: number
  demoMode?: boolean
  resetClock?: boolean
  beneficiaries?: Beneficiary[]
  protectedAssets?: ProtectedAsset[]
  alerts?: VaultAlerts
  activityHeartbeat?: boolean
}

export const CATEGORIES: AssetCategory[] = ['stablecoin', 'rwa', 'memecoin', 'nft']

export const CATEGORY_META: Record<AssetCategory, { label: string; short: string; hint: string }> = {
  stablecoin: { label: 'Stablecoins', short: 'Cash', hint: 'Dollar tokens an heir can treat like cash.' },
  rwa: { label: 'Tokenized Stocks', short: 'RWAs', hint: 'Stocks and funds represented on Solana.' },
  memecoin: { label: 'Memecoins & SPL Tokens', short: 'Tokens', hint: 'SOL, memecoins, and other SPL tokens.' },
  nft: { label: 'NFTs', short: 'NFTs', hint: 'Collectibles valued at CoinGecko floor prices.' },
}

export const INACTIVITY_WEEKS = [4, 8, 12, 26, 52] as const

export const RELATIONSHIPS = [
  'Spouse',
  'Child',
  'Sibling',
  'Parent',
  'Partner',
  'Friend',
  'Executor',
  'Trust',
  'Other',
] as const
