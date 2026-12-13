import { fail } from '@/lib/api'
import { claimShare } from '@/lib/vault-service'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params
    const body = (await request.json()) as {
      wallet?: string
      mode?: 'message' | 'memo'
      message?: string
      signature?: string
    }
    if (!body.wallet || !body.signature || !body.mode) {
      return fail(new Error('Wallet, mode, and signature are required.'))
    }
    const vault =
      body.mode === 'message'
        ? await claimShare(id, body.wallet, { mode: 'message', message: body.message || '', signature: body.signature })
        : await claimShare(id, body.wallet, { mode: 'memo', signature: body.signature })
    return Response.json({ vault })
  } catch (error) {
    return fail(error)
  }
}
