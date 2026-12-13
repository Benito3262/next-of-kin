'use client'

import { PublicKey, SystemProgram, Transaction, TransactionInstruction, type Connection } from '@solana/web3.js'

export const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')

export function memoInstruction(signer: PublicKey, memo: string) {
  return new TransactionInstruction({
    programId: MEMO_PROGRAM_ID,
    keys: [{ pubkey: signer, isSigner: true, isWritable: false }],
    data: Buffer.from(memo, 'utf8'),
  })
}

export function transferInstruction(from: PublicKey, to: string, lamports: number) {
  return SystemProgram.transfer({
    fromPubkey: from,
    toPubkey: new PublicKey(to),
    lamports,
  })
}

type SendTransaction = (transaction: Transaction, connection: Connection) => Promise<string>

export async function sendAndConfirm(
  connection: Connection,
  sendTransaction: SendTransaction,
  instructions: TransactionInstruction[],
): Promise<string> {
  const transaction = new Transaction().add(...instructions)
  const signature = await sendTransaction(transaction, connection)
  await connection.confirmTransaction(signature, 'confirmed')
  return signature
}

export const DEVNET_FAUCET_URL = 'https://faucet.solana.com'

export async function requestDevnetAirdrop(connection: Connection, owner: PublicKey): Promise<string> {
  try {
    const signature = await connection.requestAirdrop(owner, 1_000_000_000)
    await connection.confirmTransaction(signature, 'confirmed')
    return signature
  } catch {
    // The public Devnet RPC faucet now answers 410 Gone. Send people to a web faucet instead.
    if (typeof window !== 'undefined') window.open(DEVNET_FAUCET_URL, '_blank', 'noopener,noreferrer')
    throw new Error('The public Devnet RPC faucet is closed, so we opened faucet.solana.com in a new tab. Paste your wallet address there to get free Devnet SOL.')
  }
}
