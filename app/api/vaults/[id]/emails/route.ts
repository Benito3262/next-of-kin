import { fail } from '@/lib/api'
import { dispatchEmails, getVault } from '@/lib/vault-service'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params
    const vault = await getVault(id)
    return Response.json({ emails: vault.emails })
  } catch (error) {
    return fail(error)
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params
    const body = (await request.json()) as { kind?: 'warning' | 'claim' }
    if (body.kind !== 'warning' && body.kind !== 'claim') return fail(new Error('Kind must be warning or claim.'))
    const vault = await dispatchEmails(id, body.kind)
    return Response.json({ vault })
  } catch (error) {
    return fail(error)
  }
}
