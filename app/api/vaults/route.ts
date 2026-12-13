import { fail } from '@/lib/api'
import type { Beneficiary } from '@/lib/types'
import { createVault, getVaultForOwner, getVaultsForHeir } from '@/lib/vault-service'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const owner = url.searchParams.get('owner')
    const beneficiary = url.searchParams.get('beneficiary')
    if (owner) {
      const vault = await getVaultForOwner(owner)
      return Response.json({ vault })
    }
    if (beneficiary) {
      const vaults = await getVaultsForHeir(beneficiary)
      return Response.json({ vaults })
    }
    return fail(new Error('Pass an owner or beneficiary wallet.'))
  } catch (error) {
    return fail(error)
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      ownerWallet?: string
      ownerName?: string
      ownerEmail?: string
      demoMode?: boolean
      inactivityWeeks?: number
      beneficiaries?: Beneficiary[]
    }
    if (!body.ownerWallet) return fail(new Error('Owner wallet is required.'))
    const vault = await createVault({
      ownerWallet: body.ownerWallet,
      ownerName: body.ownerName,
      ownerEmail: body.ownerEmail,
      demoMode: body.demoMode,
      inactivityWeeks: body.inactivityWeeks,
      beneficiaries: body.beneficiaries,
    })
    return Response.json({ vault })
  } catch (error) {
    return fail(error)
  }
}
