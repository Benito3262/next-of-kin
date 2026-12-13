import { Keypair } from '@solana/web3.js'
import { isEmail, looksLikeAddress } from './format'
import { claimEmail, deliverEmail, warningEmail } from './email'
import { claimMemo, claimMessage, checkInMemo, withdrawMemo } from './messages'
import { phaseSnapshot } from './phase'
import { quoteHoldings } from './quote'
import {
  findVault,
  findVaultByOwner,
  findVaultsByBeneficiary,
  insertVault,
  newId,
  saveVault,
  toPublic,
} from './store'
import {
  devnetConnection,
  latestOwnerActivity,
  transferFromVault,
  vaultBalance,
  verifyClaimMemo,
  verifyDeposit,
  verifyOwnerMemo,
  verifySignedMessage,
} from './solana-server'
import {
  INACTIVITY_WEEKS,
  type AssetQuote,
  type Beneficiary,
  type ProtectedAsset,
  type PublicVault,
  type VaultPatch,
  type VaultRecord,
} from './types'

const activityGate = new Map<string, number>()

async function rentReserve(): Promise<number> {
  try {
    return await devnetConnection().getMinimumBalanceForRentExemption(0)
  } catch {
    return 890_880
  }
}

function assertWeeks(weeks: number) {
  if (!(INACTIVITY_WEEKS as readonly number[]).includes(weeks)) {
    throw new Error('Inactivity must be 4, 8, 12, 26, or 52 weeks.')
  }
}

function normalizeBeneficiaries(list: Beneficiary[]): Beneficiary[] {
  if (list.length > 12) throw new Error('A vault can name up to 12 beneficiaries.')
  const beneficiaries = list.map((heir) => ({
    id: heir.id && /^[a-zA-Z0-9_-]{4,48}$/.test(heir.id) ? heir.id : newId('heir'),
    name: heir.name.trim().slice(0, 80),
    relationship: heir.relationship.trim().slice(0, 40) || 'Heir',
    wallet: heir.wallet.trim(),
    email: heir.email.trim().slice(0, 160),
    sharePercent: Math.round(Number(heir.sharePercent) * 100) / 100,
  }))
  for (const heir of beneficiaries) {
    if (!heir.name) throw new Error('Every heir needs a name.')
    if (!isEmail(heir.email)) throw new Error(`Add a real email for ${heir.name}.`)
    if (!looksLikeAddress(heir.wallet)) throw new Error(`The Solana address for ${heir.name} looks wrong.`)
    if (heir.sharePercent < 0 || heir.sharePercent > 100) throw new Error(`Share for ${heir.name} must be between 0 and 100.`)
  }
  if (beneficiaries.length) {
    const sum = beneficiaries.reduce((total, heir) => total + heir.sharePercent, 0)
    if (Math.abs(sum - 100) > 0.05) {
      throw new Error(`Shares add up to ${sum.toFixed(2)}%. They need to equal 100%.`)
    }
  }
  return beneficiaries
}

function normalizeAssets(list: ProtectedAsset[]): ProtectedAsset[] {
  if (list.length > 40) throw new Error('Protect up to 40 assets on one vault.')
  return list.map((asset) => {
    const amount = Number(asset.amount)
    if (!Number.isFinite(amount) || amount < 0) throw new Error(`Amount for ${asset.symbol || 'an asset'} is invalid.`)
    if (!asset.mint || asset.mint.length < 8) throw new Error('Each protected asset needs a mint or collection id.')
    return {
      mint: asset.mint,
      symbol: (asset.symbol || 'ASSET').slice(0, 16),
      name: (asset.name || asset.symbol || 'Asset').slice(0, 80),
      category: asset.category,
      amount,
      decimals: Number.isFinite(asset.decimals) ? asset.decimals : 0,
      coinId: asset.coinId,
      nftId: asset.nftId,
      native: asset.native,
    }
  })
}

async function escrowOf(vault: VaultRecord): Promise<number> {
  try {
    return await vaultBalance(vault.vaultPubkey)
  } catch {
    const deposited = vault.deposits.reduce((sum, item) => sum + item.lamports, 0)
    const spent =
      vault.withdrawals.reduce((sum, item) => sum + item.lamports, 0) +
      vault.claims.reduce((sum, item) => sum + item.lamports, 0)
    return Math.max(0, deposited - spent)
  }
}

export async function present(vault: VaultRecord): Promise<PublicVault> {
  return toPublic(vault, await escrowOf(vault))
}

async function must(id: string): Promise<VaultRecord> {
  const vault = await findVault(id)
  if (!vault) throw new Error('Vault not found.')
  return vault
}

function remember(vault: VaultRecord, message: string, type: VaultRecord['events'][number]['type'], signature?: string) {
  vault.events.unshift({ id: newId('evt'), type, message, at: Date.now(), signature })
  vault.events = vault.events.slice(0, 40)
}

function signatureUsed(vault: VaultRecord, signature: string): boolean {
  return (
    vault.deposits.some((item) => item.signature === signature) ||
    vault.checkIns.some((item) => item.signature === signature) ||
    vault.withdrawals.some((item) => item.signature === signature || item.authSignature === signature) ||
    vault.claims.some((item) => item.signature === signature)
  )
}

export async function createVault(input: {
  ownerWallet: string
  ownerName?: string
  ownerEmail?: string
  demoMode?: boolean
  inactivityWeeks?: number
  beneficiaries?: Beneficiary[]
}): Promise<PublicVault> {
  if (!looksLikeAddress(input.ownerWallet)) throw new Error('Connect a valid Solana wallet first.')
  const existing = await findVaultByOwner(input.ownerWallet)
  if (existing) return present(existing)
  const weeks = input.inactivityWeeks ?? 12
  assertWeeks(weeks)
  const keypair = Keypair.generate()
  const now = Date.now()
  const vault: VaultRecord = {
    id: newId('nk'),
    ownerWallet: input.ownerWallet,
    ownerName: (input.ownerName || 'Estate owner').trim().slice(0, 80),
    ownerEmail: (input.ownerEmail || '').trim(),
    inactivityWeeks: weeks,
    demoMode: Boolean(input.demoMode),
    lastCheckIn: now,
    createdAt: now,
    vaultPubkey: keypair.publicKey.toBase58(),
    vaultSecret: Array.from(keypair.secretKey),
    beneficiaries: normalizeBeneficiaries(input.beneficiaries ?? []),
    protectedAssets: [],
    alerts: { warning: true, claim: true },
    activityHeartbeat: true,
    warningEmailForCheckIn: null,
    claimEmailForCheckIn: null,
    deposits: [],
    withdrawals: [],
    checkIns: [],
    claims: [],
    emails: [],
    events: [],
  }
  if (vault.ownerEmail && !isEmail(vault.ownerEmail)) throw new Error('Owner email looks wrong.')
  remember(vault, 'Vault opened. A Devnet escrow address is ready for SOL.', 'created')
  await insertVault(vault)
  return present(vault)
}

export async function updateVault(id: string, ownerWallet: string, patch: VaultPatch): Promise<PublicVault> {
  const vault = await must(id)
  if (vault.ownerWallet !== ownerWallet) throw new Error('Only the owner wallet can edit this vault.')
  if (patch.ownerName != null) vault.ownerName = patch.ownerName.trim().slice(0, 80) || vault.ownerName
  if (patch.ownerEmail != null) {
    const email = patch.ownerEmail.trim()
    if (email && !isEmail(email)) throw new Error('Owner email looks wrong.')
    vault.ownerEmail = email
  }
  if (patch.inactivityWeeks != null) {
    assertWeeks(patch.inactivityWeeks)
    vault.inactivityWeeks = patch.inactivityWeeks
  }
  if (patch.demoMode != null) vault.demoMode = Boolean(patch.demoMode)
  if (patch.activityHeartbeat != null) vault.activityHeartbeat = Boolean(patch.activityHeartbeat)
  if (patch.alerts) {
    vault.alerts = { warning: Boolean(patch.alerts.warning), claim: Boolean(patch.alerts.claim) }
  }
  if (patch.beneficiaries) vault.beneficiaries = normalizeBeneficiaries(patch.beneficiaries)
  if (patch.protectedAssets) vault.protectedAssets = normalizeAssets(patch.protectedAssets)
  if (patch.resetClock) {
    vault.lastCheckIn = Date.now()
    vault.warningEmailForCheckIn = null
    vault.claimEmailForCheckIn = null
    remember(
      vault,
      vault.demoMode ? 'Two-minute demo clock started.' : 'Inactivity clock reset.',
      'clock',
    )
  } else {
    remember(vault, 'Vault details updated.', 'edit')
  }
  await saveVault(vault)
  return present(vault)
}

export async function getVault(id: string): Promise<PublicVault> {
  return present(await must(id))
}

export async function getVaultForOwner(owner: string): Promise<PublicVault | null> {
  const vault = await findVaultByOwner(owner)
  return vault ? present(vault) : null
}

export async function getVaultsForHeir(wallet: string): Promise<PublicVault[]> {
  const vaults = await findVaultsByBeneficiary(wallet)
  return Promise.all(vaults.map((vault) => present(vault)))
}

async function priced(vault: VaultRecord): Promise<{ quotes: AssetQuote[]; total: number; view: PublicVault }> {
  const view = await present(vault)
  const { quotes } = await quoteHoldings(vault.protectedAssets, { depth: true })
  const total = quotes.reduce((sum, quote) => sum + (quote.valueUsd ?? 0), 0)
  return { quotes, total, view }
}

async function sendWarning(vault: VaultRecord) {
  const { quotes, total, view } = await priced(vault)
  const letter = warningEmail(view, quotes, total)
  const to = vault.ownerEmail || 'owner-not-set@example.com'
  const entry = await deliverEmail({ to, subject: letter.subject, html: letter.html, kind: 'warning' })
  remember(vault, `Owner warning prepared for ${to}.`, 'email')
  return [entry]
}

async function sendClaims(vault: VaultRecord) {
  if (!vault.beneficiaries.length) {
    const entry = await deliverEmail({
      to: vault.ownerEmail || 'owner-not-set@example.com',
      subject: 'Next of Kin could not email heirs',
      html: '<p>No beneficiaries are registered, so claim notices were not sent.</p>',
      kind: 'claim',
    })
    entry.error = entry.error || 'Add at least one beneficiary.'
    entry.status = 'preview'
    return [entry]
  }
  const { quotes, total, view } = await priced(vault)
  const entries = []
  for (const heir of vault.beneficiaries) {
    const letter = claimEmail(view, heir, quotes, total)
    entries.push(
      await deliverEmail({
        to: heir.email,
        subject: letter.subject,
        html: letter.html,
        kind: 'claim',
        beneficiaryName: heir.name,
      }),
    )
  }
  remember(vault, `Claim notices prepared for ${vault.beneficiaries.length} heir${vault.beneficiaries.length === 1 ? '' : 's'}.`, 'email')
  return entries
}

export async function dispatchEmails(id: string, kind: 'warning' | 'claim'): Promise<PublicVault> {
  const vault = await must(id)
  const entries = kind === 'warning' ? await sendWarning(vault) : await sendClaims(vault)
  if (kind === 'warning') vault.warningEmailForCheckIn = vault.lastCheckIn
  else vault.claimEmailForCheckIn = vault.lastCheckIn
  vault.emails.unshift(...entries)
  vault.emails = vault.emails.slice(0, 30)
  await saveVault(vault)
  return present(vault)
}

export async function tickVault(id: string): Promise<PublicVault> {
  const vault = await must(id)
  let changed = false
  const now = Date.now()
  const lastScan = activityGate.get(id) ?? 0
  const scanEvery = vault.demoMode ? 12_000 : 120_000
  if (vault.activityHeartbeat && now - lastScan > scanEvery) {
    activityGate.set(id, now)
    try {
      const activity = await latestOwnerActivity(vault.ownerWallet, vault.lastCheckIn)
      if (activity && !signatureUsed(vault, activity.signature)) {
        vault.lastCheckIn = activity.at
        vault.warningEmailForCheckIn = null
        vault.claimEmailForCheckIn = null
        remember(vault, 'Outgoing Devnet activity reset the inactivity clock.', 'clock', activity.signature)
        changed = true
      }
    } catch {
      // Public Devnet RPC can rate-limit. The signed check-in still works.
    }
  }

  const phase = phaseSnapshot(vault)
  if (phase.phase === 'warning' && vault.alerts.warning && vault.warningEmailForCheckIn !== vault.lastCheckIn) {
    const entries = await sendWarning(vault)
    vault.emails.unshift(...entries)
    vault.warningEmailForCheckIn = vault.lastCheckIn
    changed = true
  }
  if (phase.phase === 'triggered' && vault.alerts.claim && vault.claimEmailForCheckIn !== vault.lastCheckIn) {
    const entries = await sendClaims(vault)
    vault.emails.unshift(...entries)
    vault.claimEmailForCheckIn = vault.lastCheckIn
    changed = true
  }
  if (changed) {
    vault.emails = vault.emails.slice(0, 30)
    await saveVault(vault)
  }
  return present(vault)
}

export async function recordDeposit(id: string, ownerWallet: string, signature: string): Promise<PublicVault> {
  const vault = await must(id)
  if (vault.ownerWallet !== ownerWallet) throw new Error('Only the owner can fund this vault.')
  if (signatureUsed(vault, signature)) throw new Error('That deposit is already recorded.')
  const { lamports, blockTime } = await verifyDeposit(signature, ownerWallet, vault.vaultPubkey)
  vault.deposits.unshift({ signature, lamports, at: blockTime })
  vault.lastCheckIn = Date.now()
  vault.warningEmailForCheckIn = null
  vault.claimEmailForCheckIn = null
  remember(vault, `Deposited ${(lamports / 1_000_000_000).toFixed(4)} SOL into the Devnet escrow.`, 'deposit', signature)
  await saveVault(vault)
  return present(vault)
}

export async function recordCheckIn(id: string, ownerWallet: string, signature: string): Promise<PublicVault> {
  const vault = await must(id)
  if (vault.ownerWallet !== ownerWallet) throw new Error('Only the owner can check in.')
  if (signatureUsed(vault, signature)) throw new Error('That check-in is already recorded.')
  const { blockTime } = await verifyOwnerMemo(signature, ownerWallet, checkInMemo(id))
  vault.checkIns.unshift({ signature, lamports: 0, at: blockTime })
  vault.lastCheckIn = Date.now()
  vault.warningEmailForCheckIn = null
  vault.claimEmailForCheckIn = null
  remember(vault, 'Heartbeat signed. The inactivity clock is reset.', 'checkin', signature)
  await saveVault(vault)
  return present(vault)
}

export async function withdrawEscrow(id: string, ownerWallet: string, authSignature: string): Promise<PublicVault> {
  const vault = await must(id)
  if (vault.ownerWallet !== ownerWallet) throw new Error('Only the owner can withdraw.')
  if (phaseSnapshot(vault).phase === 'triggered') {
    throw new Error('The vault is already claimable. Withdrawals are closed so heirs can take their shares.')
  }
  if (signatureUsed(vault, authSignature)) throw new Error('That authorization was already used.')
  await verifyOwnerMemo(authSignature, ownerWallet, withdrawMemo(id))
  const balance = await vaultBalance(vault.vaultPubkey)
  const lamports = balance - 5_000
  if (lamports <= 0) throw new Error('The escrow is empty.')
  const signature = await transferFromVault(vault.vaultSecret, ownerWallet, lamports)
  vault.withdrawals.unshift({ signature, authSignature, lamports, at: Date.now() })
  vault.lastCheckIn = Date.now()
  vault.warningEmailForCheckIn = null
  vault.claimEmailForCheckIn = null
  remember(vault, `Withdrew ${(lamports / 1_000_000_000).toFixed(4)} SOL back to the owner.`, 'withdraw', signature)
  await saveVault(vault)
  return present(vault)
}

export async function claimShare(
  id: string,
  wallet: string,
  proof: { mode: 'message'; message: string; signature: string } | { mode: 'memo'; signature: string },
): Promise<PublicVault> {
  const vault = await must(id)
  if (!looksLikeAddress(wallet)) throw new Error('Connect the heir wallet named on the vault.')
  if (proof.mode === 'memo') {
    if (signatureUsed(vault, proof.signature)) throw new Error('That claim signature was already used.')
    await verifyClaimMemo(proof.signature, wallet, claimMemo(id))
  } else {
    const issued = Number(proof.message.split('Issued: ')[1])
    const expected = claimMessage(id, wallet, issued)
    if (proof.message !== expected) throw new Error('The claim message does not match this vault.')
    if (!Number.isFinite(issued) || Math.abs(Date.now() - issued) > 10 * 60 * 1000) {
      throw new Error('The claim signature expired. Approve a fresh one.')
    }
    if (!verifySignedMessage(proof.message, proof.signature, wallet)) {
      throw new Error('The wallet signature could not be verified.')
    }
  }
  const balance = await vaultBalance(vault.vaultPubkey)
  const heir = vault.beneficiaries.find((item) => item.wallet === wallet)
  if (!heir) throw new Error('This wallet is not named as a beneficiary.')
  if (vault.claims.some((item) => item.wallet === wallet)) throw new Error('This heir has already claimed.')
  if (phaseSnapshot(vault).phase !== 'triggered') {
    throw new Error('This vault is not claimable yet. The inactivity clock is still running.')
  }
  const unclaimed = vault.beneficiaries.filter((item) => !vault.claims.some((claim) => claim.wallet === item.wallet))
  const shareSum = unclaimed.reduce((sum, item) => sum + item.sharePercent, 0)
  // The escrow pays its own 5,000 lamport fee. A Solana account must either stay rent-exempt or be
  // emptied to zero, so the last heir sweeps the remainder and earlier heirs leave the rent reserve behind.
  const fee = 5_000
  const isLast = unclaimed.length === 1
  const reserve = isLast ? 0 : await rentReserve()
  const spendable = Math.max(0, balance - fee - reserve)
  const lamports = isLast
    ? spendable
    : Math.floor(spendable * (heir.sharePercent / Math.max(shareSum, 0.0001)))
  if (lamports < 5_000) {
    throw new Error('The Devnet escrow does not hold enough SOL for this share. The owner needs to lock SOL first.')
  }
  const signature = await transferFromVault(vault.vaultSecret, wallet, lamports)
  vault.claims.unshift({
    wallet,
    name: heir.name,
    signature,
    lamports,
    sharePercent: heir.sharePercent,
    at: Date.now(),
  })
  remember(vault, `${heir.name} claimed ${(lamports / 1_000_000_000).toFixed(4)} SOL.`, 'claim', signature)
  await saveVault(vault)
  return present(vault)
}
