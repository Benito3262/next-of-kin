import { fail } from '@/lib/api'
import { getVault, updateVault } from '@/lib/vault-service'
import type { VaultPatch } from '@/lib/types'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params
    const vault = await getVault(id)
    return Response.json({ vault })
  } catch (error) {
    return fail(error)
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params
    const body = (await request.json()) as VaultPatch & { ownerWallet?: string }
    if (!body.ownerWallet) return fail(new Error('Owner wallet is required.'))
    const { ownerWallet, ...patch } = body
    const vault = await updateVault(id, ownerWallet, patch)
    return Response.json({ vault })
  } catch (error) {
    return fail(error)
  }
}
