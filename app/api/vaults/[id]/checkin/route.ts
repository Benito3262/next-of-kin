import { fail } from '@/lib/api'
import { recordCheckIn } from '@/lib/vault-service'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params
    const body = (await request.json()) as { ownerWallet?: string; signature?: string }
    if (!body.ownerWallet || !body.signature) return fail(new Error('Owner wallet and transaction signature are required.'))
    const vault = await recordCheckIn(id, body.ownerWallet, body.signature)
    return Response.json({ vault })
  } catch (error) {
    return fail(error)
  }
}
