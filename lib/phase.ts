import type { Phase, VaultRecord } from './types'

export const DEMO_MS = 2 * 60 * 1000
export const DEMO_WARNING_MS = 30 * 1000
export const WEEK_MS = 7 * 24 * 60 * 60 * 1000
export const WARNING_MS = 7 * WEEK_MS

export interface PhaseSnapshot {
  phase: Phase
  totalMs: number
  warningMs: number
  elapsedMs: number
  remainingMs: number
  progress: number
}

export function phaseSnapshot(
  vault: Pick<VaultRecord, 'demoMode' | 'inactivityWeeks' | 'lastCheckIn'>,
  now = Date.now(),
): PhaseSnapshot {
  const totalMs = vault.demoMode ? DEMO_MS : Math.max(1, vault.inactivityWeeks) * WEEK_MS
  const warningMs = vault.demoMode ? DEMO_WARNING_MS : Math.min(WARNING_MS, totalMs)
  const elapsedMs = Math.max(0, now - vault.lastCheckIn)
  const remainingMs = Math.max(0, totalMs - elapsedMs)
  let phase: Phase = 'active'
  if (elapsedMs >= totalMs) phase = 'triggered'
  else if (remainingMs <= warningMs) phase = 'warning'
  return {
    phase,
    totalMs,
    warningMs,
    elapsedMs,
    remainingMs,
    progress: totalMs === 0 ? 0 : Math.min(1, remainingMs / totalMs),
  }
}

export const PHASE_COPY: Record<Phase, { label: string; lede: string }> = {
  active: {
    label: 'Active',
    lede: 'The clock runs from your last check-in. A signature, or an outgoing Devnet transaction, resets it.',
  },
  warning: {
    label: 'Grace window',
    lede: 'Final days (or the final 30 seconds in demo). One wallet signature puts the estate back to Active.',
  },
  triggered: {
    label: 'Claimable',
    lede: 'The inactivity period ended. Registered heirs can claim their share of the Devnet escrow.',
  },
}
