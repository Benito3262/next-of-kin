'use client'

import { ClaimPortal } from '@/components/pages/ClaimPortal'
import { useParams } from 'next/navigation'

export default function Page() {
  const params = useParams<{ vaultId: string }>()
  return <ClaimPortal vaultId={params.vaultId} />
}
