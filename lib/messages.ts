export function checkInMemo(vaultId: string): string {
  return `NOK|CHECKIN|${vaultId}`
}

export function withdrawMemo(vaultId: string): string {
  return `NOK|WITHDRAW|${vaultId}`
}

export function claimMemo(vaultId: string): string {
  return `NOK|CLAIM|${vaultId}`
}

export function claimMessage(vaultId: string, wallet: string, issued: number): string {
  return `Next of Kin claim\nVault: ${vaultId}\nWallet: ${wallet}\nIssued: ${issued}`
}
