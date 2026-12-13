import type { AssetCategory, ProtectedAsset } from './types'

export interface CatalogSeed {
  mint: string
  symbol: string
  name: string
  category: AssetCategory
  decimals: number
  coinId?: string
  nftId?: string
  native?: boolean
}

export const TOKEN_CATALOG: CatalogSeed[] = [
  { mint: 'So11111111111111111111111111111111111111112', symbol: 'SOL', name: 'Solana', category: 'memecoin', decimals: 9, coinId: 'solana', native: true },
  { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', symbol: 'USDC', name: 'USD Coin', category: 'stablecoin', decimals: 6, coinId: 'usd-coin' },
  { mint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', symbol: 'USDT', name: 'Tether', category: 'stablecoin', decimals: 6, coinId: 'tether' },
  { mint: '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo', symbol: 'PYUSD', name: 'PayPal USD', category: 'stablecoin', decimals: 6, coinId: 'paypal-usd' },
  { mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh', symbol: 'NVDAx', name: 'NVIDIA xStock', category: 'rwa', decimals: 8, coinId: 'nvidia-xstock' },
  { mint: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB', symbol: 'TSLAx', name: 'Tesla xStock', category: 'rwa', decimals: 8, coinId: 'tesla-xstock' },
  { mint: 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp', symbol: 'AAPLx', name: 'Apple xStock', category: 'rwa', decimals: 8, coinId: 'apple-xstock' },
  { mint: 'Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu', symbol: 'METAx', name: 'Meta xStock', category: 'rwa', decimals: 8, coinId: 'meta-xstock' },
  { mint: 'Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg', symbol: 'AMZNx', name: 'Amazon xStock', category: 'rwa', decimals: 8, coinId: 'amazon-xstock' },
  { mint: 'XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN', symbol: 'GOOGLx', name: 'Alphabet xStock', category: 'rwa', decimals: 8, coinId: 'alphabet-xstock' },
  { mint: 'XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ', symbol: 'MSTRx', name: 'MicroStrategy xStock', category: 'rwa', decimals: 8, coinId: 'microstrategy-xstock' },
  { mint: 'XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1', symbol: 'CRCLx', name: 'Circle xStock', category: 'rwa', decimals: 8, coinId: 'circle-xstock' },
  { mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', symbol: 'BONK', name: 'Bonk', category: 'memecoin', decimals: 5, coinId: 'bonk' },
  { mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', symbol: 'WIF', name: 'dogwifhat', category: 'memecoin', decimals: 6, coinId: 'dogwifcoin' },
  { mint: '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr', symbol: 'POPCAT', name: 'Popcat', category: 'memecoin', decimals: 9, coinId: 'popcat' },
  { mint: 'MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5', symbol: 'MEW', name: 'cat in a dogs world', category: 'memecoin', decimals: 5, coinId: 'cat-in-a-dogs-world' },
  { mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', symbol: 'JUP', name: 'Jupiter', category: 'memecoin', decimals: 6, coinId: 'jupiter-exchange-solana' },
  { mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R', symbol: 'RAY', name: 'Raydium', category: 'memecoin', decimals: 6, coinId: 'raydium' },
  { mint: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3', symbol: 'PYTH', name: 'Pyth Network', category: 'memecoin', decimals: 6, coinId: 'pyth-network' },
]

export const NFT_CATALOG: CatalogSeed[] = [
  { mint: 'nft:mad-lads', symbol: 'MAD', name: 'Mad Lads', category: 'nft', decimals: 0, nftId: 'mad-lads' },
  { mint: 'nft:claynosaurz', symbol: 'CLAY', name: 'Claynosaurz', category: 'nft', decimals: 0, nftId: 'claynosaurz' },
  { mint: 'nft:tensorians', symbol: 'TNSR', name: 'Tensorians', category: 'nft', decimals: 0, nftId: 'tensorians' },
  { mint: 'nft:famous-fox-federation', symbol: 'FFF', name: 'Famous Fox Federation', category: 'nft', decimals: 0, nftId: 'famous-fox-federation' },
  { mint: 'nft:okay-bears', symbol: 'OKAY', name: 'Okay Bears', category: 'nft', decimals: 0, nftId: 'okay-bears' },
  { mint: 'nft:degods', symbol: 'DEGODS', name: 'DeGods', category: 'nft', decimals: 0, nftId: 'degods' },
]

export const CATALOG: CatalogSeed[] = [...TOKEN_CATALOG, ...NFT_CATALOG]

const BY_MINT = new Map(CATALOG.map((asset) => [asset.mint, asset]))
const BY_SYMBOL = new Map(CATALOG.map((asset) => [asset.symbol.toUpperCase(), asset]))

export function catalogByMint(mint: string): CatalogSeed | undefined {
  return BY_MINT.get(mint)
}

export function catalogBySymbol(symbol: string): CatalogSeed | undefined {
  return BY_SYMBOL.get(symbol.toUpperCase())
}

export const SAMPLE_ESTATE: ProtectedAsset[] = [
  { mint: 'So11111111111111111111111111111111111111112', symbol: 'SOL', name: 'Solana', category: 'memecoin', amount: 12.4, decimals: 9, coinId: 'solana', native: true },
  { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', symbol: 'USDC', name: 'USD Coin', category: 'stablecoin', amount: 4200, decimals: 6, coinId: 'usd-coin' },
  { mint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', symbol: 'USDT', name: 'Tether', category: 'stablecoin', amount: 800, decimals: 6, coinId: 'tether' },
  { mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh', symbol: 'NVDAx', name: 'NVIDIA xStock', category: 'rwa', amount: 3, decimals: 8, coinId: 'nvidia-xstock' },
  { mint: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB', symbol: 'TSLAx', name: 'Tesla xStock', category: 'rwa', amount: 2, decimals: 8, coinId: 'tesla-xstock' },
  { mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', symbol: 'BONK', name: 'Bonk', category: 'memecoin', amount: 12_000_000, decimals: 5, coinId: 'bonk' },
  { mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', symbol: 'WIF', name: 'dogwifhat', category: 'memecoin', amount: 85, decimals: 6, coinId: 'dogwifcoin' },
  { mint: 'nft:mad-lads', symbol: 'MAD', name: 'Mad Lads', category: 'nft', amount: 1, decimals: 0, nftId: 'mad-lads' },
]

export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const SOL_MINT = 'So11111111111111111111111111111111111111112'
