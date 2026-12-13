import { randomBytes } from 'crypto'
import { mkdir, readFile, writeFile } from 'fs/promises'
import path from 'path'
import type { PublicVault, VaultRecord } from './types'

interface Database {
  vaults: VaultRecord[]
}

const directory = () => process.env.VAULT_DATA_DIR || '/tmp/next-of-kin'
const filePath = () => path.join(directory(), 'vaults.json')

let queue: Promise<unknown> = Promise.resolve()

function withLock<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task)
  queue = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

async function readDb(): Promise<Database> {
  try {
    const raw = await readFile(filePath(), 'utf8')
    const parsed = JSON.parse(raw) as Database
    if (!parsed || !Array.isArray(parsed.vaults)) return { vaults: [] }
    return parsed
  } catch {
    return { vaults: [] }
  }
}

async function writeDb(db: Database): Promise<void> {
  await mkdir(directory(), { recursive: true })
  const temporary = `${filePath()}.${randomBytes(4).toString('hex')}.tmp`
  await writeFile(temporary, JSON.stringify(db), 'utf8')
  await writeFile(filePath(), JSON.stringify(db), 'utf8')
  const { unlink } = await import('fs/promises')
  await unlink(temporary).catch(() => undefined)
}

export function toPublic(vault: VaultRecord, escrowLamports: number): PublicVault {
  const { vaultSecret: _secret, ...rest } = vault
  return { ...rest, escrowLamports }
}

export async function listVaults(): Promise<VaultRecord[]> {
  const db = await readDb()
  return db.vaults
}

export async function findVault(id: string): Promise<VaultRecord | undefined> {
  const db = await readDb()
  return db.vaults.find((vault) => vault.id === id)
}

export async function findVaultByOwner(owner: string): Promise<VaultRecord | undefined> {
  const db = await readDb()
  return db.vaults.find((vault) => vault.ownerWallet === owner)
}

export async function findVaultsByBeneficiary(wallet: string): Promise<VaultRecord[]> {
  const db = await readDb()
  return db.vaults.filter((vault) => vault.beneficiaries.some((heir) => heir.wallet === wallet))
}

export async function insertVault(vault: VaultRecord): Promise<VaultRecord> {
  return withLock(async () => {
    const db = await readDb()
    db.vaults = db.vaults.filter((existing) => existing.ownerWallet !== vault.ownerWallet)
    db.vaults.unshift(vault)
    await writeDb(db)
    return vault
  })
}

export async function saveVault(vault: VaultRecord): Promise<VaultRecord> {
  return withLock(async () => {
    const db = await readDb()
    const index = db.vaults.findIndex((existing) => existing.id === vault.id)
    if (index === -1) db.vaults.unshift(vault)
    else db.vaults[index] = vault
    await writeDb(db)
    return vault
  })
}

export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(5).toString('hex')}`
}
