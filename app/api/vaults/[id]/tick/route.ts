import { fail } from '@/lib/api'
import { tickVault } from '@/lib/vault-service'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params
    const vault = await tickVault(id)
    return Response.json({ vault })
  } catch (error) {
    return fail(error)
  }
}
