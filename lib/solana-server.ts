import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  type VersionedTransactionResponse,
} from '@solana/web3.js'
import bs58 from 'bs58'
import nacl from 'tweetnacl'

export const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')
export const TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
export const TOKEN_2022_PROGRAM_ID = new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb')

export function devnetConnection(): Connection {
  return new Connection(process.env.SOLANA_RPC_DEVNET || 'https://api.devnet.solana.com', 'confirmed')
}

export function mainnetConnection(): Connection {
  return new Connection(process.env.SOLANA_RPC_MAINNET || 'https://api.mainnet-beta.solana.com', 'confirmed')
}

export function clusterConnection(cluster: 'devnet' | 'mainnet'): Connection {
  return cluster === 'mainnet' ? mainnetConnection() : devnetConnection()
}

function accountKeys(tx: VersionedTransactionResponse): PublicKey[] {
  const message = tx.transaction.message
  const loaded = tx.meta?.loadedAddresses
  if ('staticAccountKeys' in message) {
    return [
      ...message.staticAccountKeys,
      ...(loaded?.writable ?? []),
      ...(loaded?.readonly ?? []),
    ]
  }
  const legacy = message as { accountKeys?: PublicKey[] }
  return legacy.accountKeys ?? []
}

function memoStrings(tx: VersionedTransactionResponse, keys: PublicKey[]): string[] {
  const instructions = tx.transaction.message.compiledInstructions
  const memos: string[] = []
  for (const instruction of instructions) {
    const program = keys[instruction.programIdIndex]
    if (program && program.equals(MEMO_PROGRAM_ID)) {
      memos.push(Buffer.from(instruction.data).toString('utf8'))
    }
  }
  return memos
}

async function fetchTx(connection: Connection, signature: string): Promise<VersionedTransactionResponse | null> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const tx = await connection.getTransaction(signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    })
    if (tx) return tx
    await new Promise((resolve) => setTimeout(resolve, 700))
  }
  return null
}

export async function verifyOwnerMemo(signature: string, owner: string, memo: string): Promise<{ blockTime: number }> {
  const tx = await fetchTx(devnetConnection(), signature)
  if (!tx) throw new Error('Transaction not found on Devnet yet. Wait a moment and try again.')
  if (tx.meta?.err) throw new Error('The Devnet transaction failed.')
  const keys = accountKeys(tx)
  if (!keys[0]?.equals(new PublicKey(owner))) {
    throw new Error('That transaction was not signed by the vault owner.')
  }
  const memos = memoStrings(tx, keys)
  if (!memos.some((entry) => entry.includes(memo))) {
    throw new Error('The memo does not match this vault.')
  }
  const blockTime = (tx.blockTime ?? Math.floor(Date.now() / 1000)) * 1000
  if (Date.now() - blockTime > 20 * 60 * 1000) {
    throw new Error('That signature is older than 20 minutes. Sign a fresh one.')
  }
  return { blockTime }
}

export async function verifyDeposit(
  signature: string,
  owner: string,
  vaultPubkey: string,
): Promise<{ lamports: number; blockTime: number }> {
  const tx = await fetchTx(devnetConnection(), signature)
  if (!tx) throw new Error('Deposit transaction not found on Devnet yet.')
  if (tx.meta?.err) throw new Error('The deposit transaction failed.')
  const keys = accountKeys(tx)
  if (!keys[0]?.equals(new PublicKey(owner))) {
    throw new Error('The deposit was not signed by the vault owner.')
  }
  const index = keys.findIndex((key) => key.equals(new PublicKey(vaultPubkey)))
  if (index < 0) throw new Error('That transaction does not credit this vault.')
  const lamports = (tx.meta?.postBalances[index] ?? 0) - (tx.meta?.preBalances[index] ?? 0)
  if (lamports <= 0) throw new Error('No SOL landed in the vault.')
  const blockTime = (tx.blockTime ?? Math.floor(Date.now() / 1000)) * 1000
  return { lamports, blockTime }
}

export async function verifyClaimMemo(signature: string, wallet: string, memo: string): Promise<void> {
  const tx = await fetchTx(devnetConnection(), signature)
  if (!tx) throw new Error('Claim signature not found on Devnet yet.')
  if (tx.meta?.err) throw new Error('The claim memo transaction failed.')
  const keys = accountKeys(tx)
  if (!keys[0]?.equals(new PublicKey(wallet))) {
    throw new Error('The claim was not signed by the heir wallet.')
  }
  if (!memoStrings(tx, keys).some((entry) => entry.includes(memo))) {
    throw new Error('The claim memo does not match this vault.')
  }
}

export function verifySignedMessage(message: string, signature: string, wallet: string): boolean {
  try {
    const messageBytes = new TextEncoder().encode(message)
    const signatureBytes = bs58.decode(signature)
    const publicKey = new PublicKey(wallet).toBytes()
    return nacl.sign.detached.verify(messageBytes, signatureBytes, publicKey)
  } catch {
    return false
  }
}

export async function vaultBalance(vaultPubkey: string): Promise<number> {
  return devnetConnection().getBalance(new PublicKey(vaultPubkey), 'confirmed')
}

export async function transferFromVault(secret: number[], destination: string, lamports: number): Promise<string> {
  if (lamports <= 0) throw new Error('Nothing to send.')
  const connection = devnetConnection()
  const keypair = Keypair.fromSecretKey(Uint8Array.from(secret))
  const to = new PublicKey(destination)
  const transaction = new Transaction().add(
    SystemProgram.transfer({
      fromPubkey: keypair.publicKey,
      toPubkey: to,
      lamports,
    }),
  )
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed')
  transaction.recentBlockhash = blockhash
  transaction.feePayer = keypair.publicKey
  transaction.sign(keypair)
  const signature = await connection.sendRawTransaction(transaction.serialize(), { skipPreflight: false })
  // Poll over HTTP: WebSocket confirmations can hang inside serverless functions.
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const { value } = await connection.getSignatureStatuses([signature])
    const status = value[0]
    if (status?.err) throw new Error('The Devnet payout transaction failed.')
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') return signature
    if ((await connection.getBlockHeight('confirmed')) > lastValidBlockHeight) break
    await new Promise((resolve) => setTimeout(resolve, 750))
  }
  throw new Error('The Devnet payout was not confirmed in time. Check Solscan and try again.')
}

export interface ParsedHolding {
  mint: string
  symbol: string
  name: string
  decimals: number
  amount: number
}

export async function readWalletHoldings(address: string, cluster: 'devnet' | 'mainnet'): Promise<{
  sol: number
  tokens: ParsedHolding[]
}> {
  const connection = clusterConnection(cluster)
  const owner = new PublicKey(address)
  const sol = await connection.getBalance(owner, 'confirmed')
  const programs = [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID]
  const accounts = (
    await Promise.all(
      programs.map((programId) =>
        connection.getParsedTokenAccountsByOwner(owner, { programId }, 'confirmed').catch(() => ({ value: [] })),
      ),
    )
  ).flatMap((result) => result.value)

  const tokens: ParsedHolding[] = []
  for (const account of accounts) {
    const data = account.account.data
    if (!('parsed' in data)) continue
    const info = data.parsed?.info as { mint?: string; tokenAmount?: { uiAmount?: number; decimals?: number } } | undefined
    const token = info?.tokenAmount
    if (!info?.mint || !token) continue
    const amount = Number(token.uiAmount ?? 0)
    if (!amount) continue
    tokens.push({
      mint: String(info.mint),
      symbol: '',
      name: '',
      decimals: Number(token.decimals ?? 0),
      amount,
    })
  }
  return { sol: sol / 1_000_000_000, tokens }
}

export async function latestOwnerActivity(
  owner: string,
  sinceMs: number,
): Promise<{ signature: string; at: number } | null> {
  const connection = devnetConnection()
  const signatures = await connection.getSignaturesForAddress(new PublicKey(owner), { limit: 8 })
  for (const entry of signatures) {
    if (entry.err || !entry.blockTime) continue
    const at = entry.blockTime * 1000
    if (at <= sinceMs) return null
    const tx = await connection.getTransaction(entry.signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    })
    if (!tx || tx.meta?.err) continue
    const keys = accountKeys(tx)
    if (keys[0]?.toBase58() === owner) return { signature: entry.signature, at }
  }
  return null
}
