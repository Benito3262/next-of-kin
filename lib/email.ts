import { formatSol, formatUsd, shortAddress } from './format'
import type { AssetQuote, Beneficiary, EmailLog, PublicVault } from './types'
import { CATEGORY_META } from './types'
import { newId } from './store'
import { phaseSnapshot } from './phase'
import { formatDuration } from './format'

function origin(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '')
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return 'http://localhost:3000'
}

function shell(title: string, body: string): string {
  return `<!doctype html>
<html>
<body style="margin:0;padding:0;background:#0b0e0d;font-family:Georgia,'Iowan Old Style',serif;color:#1a1714;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0e0d;padding:28px 12px;">
    <tr><td align="center">
      <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#f6f1e6;border-radius:18px;overflow:hidden;">
        <tr><td style="background:#10241c;padding:22px 28px;color:#f4f0e6;">
          <div style="font-family:Arial,sans-serif;font-size:11px;letter-spacing:0.22em;text-transform:uppercase;color:#e2a23a;">Next of Kin</div>
          <div style="font-size:28px;line-height:1.15;margin-top:8px;">${title}</div>
        </td></tr>
        <tr><td style="padding:28px;font-size:16px;line-height:1.55;">${body}</td></tr>
        <tr><td style="padding:0 28px 24px;font-family:Arial,sans-serif;font-size:11px;color:#6d675c;">
          Figures marked in dollars use the CoinGecko API. Onchain claims in this demo settle on Solana Devnet.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
}

function estateLines(quotes: AssetQuote[]): string {
  if (!quotes.length) return '<p>No assets are listed on the estate manifest yet.</p>'
  const rows = quotes
    .filter((quote) => (quote.valueUsd ?? 0) > 0 || quote.amount > 0)
    .slice(0, 8)
    .map((quote) => {
      const value = formatUsd(quote.valueUsd)
      return `<tr>
        <td style="padding:8px 0;border-bottom:1px solid #e4dccb;">${quote.name}<br><span style="font-family:Arial,sans-serif;font-size:12px;color:#6d675c;">${CATEGORY_META[quote.category].label} · ${quote.liquidity.label}</span></td>
        <td style="padding:8px 0;border-bottom:1px solid #e4dccb;text-align:right;font-family:Arial,sans-serif;">${value}</td>
      </tr>`
    })
    .join('')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>`
}

export function warningEmail(vault: PublicVault, quotes: AssetQuote[], totalUsd: number): { subject: string; html: string } {
  const phase = phaseSnapshot(vault)
  const subject = 'Your Next of Kin vault is in its grace window'
  const heirs = vault.beneficiaries
    .map((heir) => `${heir.name} (${heir.relationship}) · ${heir.sharePercent}%`)
    .join('<br>')
  const html = shell(
    'The grace window is open.',
    `<p style="margin-top:0;">${vault.ownerName || 'Hello'},</p>
     <p>Your estate vault has gone quiet. If you are well, one signature from your wallet resets the clock immediately. If the timer reaches zero, each person below receives a claim link.</p>
     <p style="font-family:Arial,sans-serif;font-size:13px;letter-spacing:0.14em;text-transform:uppercase;color:#8a5a12;">Time remaining</p>
     <p style="font-size:32px;margin:4px 0 16px;">${formatDuration(phase.remainingMs, vault.demoMode)}</p>
     <p style="font-family:Arial,sans-serif;">Protected estate, valued live: <strong>${formatUsd(totalUsd)}</strong><br>Devnet escrow: <strong>${formatSol(vault.escrowLamports)}</strong></p>
     ${estateLines(quotes)}
     <p style="margin-top:18px;"><strong>Heirs on file</strong><br><span style="font-family:Arial,sans-serif;font-size:14px;">${heirs || 'None yet.'}</span></p>
     <p style="margin-top:22px;"><a href="${origin()}/checkin" style="display:inline-block;background:#1f9d6a;color:#f4f0e6;text-decoration:none;font-family:Arial,sans-serif;padding:12px 18px;border-radius:999px;">Check in and reset the clock</a></p>`,
  )
  return { subject, html }
}

export function claimEmail(
  vault: PublicVault,
  heir: Beneficiary,
  quotes: AssetQuote[],
  totalUsd: number,
): { subject: string; html: string } {
  const shareValue = totalUsd * (heir.sharePercent / 100)
  const subject = `${vault.ownerName || 'An estate'} is ready for you to claim`
  const guidance = quotes
    .filter((quote) => (quote.valueUsd ?? 0) > 1)
    .slice(0, 4)
    .map((quote) => `<li><strong>${quote.symbol}</strong> — ${quote.liquidity.label}. ${quote.liquidity.detail}</li>`)
    .join('')
  const html = shell(
    `${heir.name}, this is your share.`,
    `<p style="margin-top:0;">You were named as ${heir.relationship.toLowerCase()} on a Solana estate vault. You do not need to be a crypto expert to read this.</p>
     <p style="font-family:Arial,sans-serif;font-size:13px;letter-spacing:0.14em;text-transform:uppercase;color:#8a5a12;">Your inheritance</p>
     <p style="font-size:36px;margin:4px 0 6px;">${formatUsd(shareValue)}</p>
     <p style="font-family:Arial,sans-serif;color:#4d483f;">${heir.sharePercent}% of an estate valued at ${formatUsd(totalUsd)} by CoinGecko. Your claimable Devnet escrow share is about ${formatSol(Math.floor(vault.escrowLamports * (heir.sharePercent / 100)))}, sent to ${shortAddress(heir.wallet)}.</p>
     ${estateLines(quotes)}
     ${guidance ? `<p style="margin-top:16px;"><strong>Before anyone sells</strong></p><ul style="font-family:Arial,sans-serif;font-size:14px;padding-left:18px;">${guidance}</ul>` : ''}
     <p>The claim page explains each asset in plain English, shows what is easy to turn into dollars, and lets you send your escrow share to your own wallet. Creating a free Solana wallet (Phantom or Solflare) is enough. The approval step does not charge a fee.</p>
     <p style="margin-top:22px;"><a href="${origin()}/claim/${vault.id}" style="display:inline-block;background:#1f9d6a;color:#f4f0e6;text-decoration:none;font-family:Arial,sans-serif;padding:12px 18px;border-radius:999px;">Open your claim</a></p>`,
  )
  return { subject, html }
}

export async function deliverEmail(input: {
  to: string
  subject: string
  html: string
  kind: EmailLog['kind']
  beneficiaryName?: string
}): Promise<EmailLog> {
  const entry: EmailLog = {
    id: newId('mail'),
    kind: input.kind,
    to: input.to,
    subject: input.subject,
    html: input.html,
    status: 'preview',
    at: Date.now(),
    beneficiaryName: input.beneficiaryName,
  }
  const key = process.env.RESEND_API_KEY?.trim()
  if (!key) {
    entry.status = 'preview'
    entry.error = 'RESEND_API_KEY is not set. Preview only.'
    return entry
  }
  if (!input.to || !input.to.includes('@') || input.to.endsWith('@example.com')) {
    entry.status = 'preview'
    entry.error = 'Recipient is a placeholder. Preview only.'
    return entry
  }
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL || 'Next of Kin <onboarding@resend.dev>',
        to: input.to,
        subject: input.subject,
        html: input.html,
      }),
    })
    const payload = (await response.json().catch(() => ({}))) as { message?: string; error?: string }
    if (!response.ok) {
      entry.status = 'failed'
      entry.error = payload.message || payload.error || `Resend returned ${response.status}`
      return entry
    }
    entry.status = 'sent'
    return entry
  } catch (error) {
    entry.status = 'failed'
    entry.error = error instanceof Error ? error.message : 'Email send failed'
    return entry
  }
}
