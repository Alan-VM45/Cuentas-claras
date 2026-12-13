import type { HouseholdMember, Settlement, Transaction } from '../../types'

export interface DebtTransfer {
  fromUid: string
  toUid: string
  amount: number
}

export function calculateDebtTransfers(
  transactions: Transaction[],
  settlements: Settlement[],
  members: HouseholdMember[],
): DebtTransfer[] {
  const memberIds = members.map((member) => member.uid).sort()
  if (memberIds.length < 2) return []
  const balances = new Map(memberIds.map((uid) => [uid, 0]))

  for (const transaction of transactions) {
    if (transaction.type !== 'expense' || !transaction.shared || !balances.has(transaction.paidBy)) continue
    const cents = Math.round(transaction.amount * 100)
    const baseShare = Math.floor(cents / memberIds.length)
    let remainingCents = cents - baseShare * memberIds.length
    const shares = new Map<string, number>()
    for (const uid of memberIds) {
      const share = baseShare + (remainingCents > 0 ? 1 : 0)
      if (remainingCents > 0) remainingCents -= 1
      shares.set(uid, share)
    }

    for (const uid of memberIds) {
      const share = shares.get(uid) ?? 0
      const change = uid === transaction.paidBy ? cents - share : -share
      balances.set(uid, (balances.get(uid) ?? 0) + change)
    }
  }

  for (const settlement of settlements) {
    const cents = Math.round(settlement.amount * 100)
    if (balances.has(settlement.fromUid)) {
      balances.set(settlement.fromUid, (balances.get(settlement.fromUid) ?? 0) + cents)
    }
    if (balances.has(settlement.toUid)) {
      balances.set(settlement.toUid, (balances.get(settlement.toUid) ?? 0) - cents)
    }
  }

  const creditors = [...balances.entries()]
    .filter(([, balance]) => balance > 0)
    .map(([uid, balance]) => ({ uid, cents: balance }))
    .sort((a, b) => b.cents - a.cents)
  const debtors = [...balances.entries()]
    .filter(([, balance]) => balance < 0)
    .map(([uid, balance]) => ({ uid, cents: -balance }))
    .sort((a, b) => b.cents - a.cents)
  const transfers: DebtTransfer[] = []

  for (const debtor of debtors) {
    for (const creditor of creditors) {
      if (debtor.cents <= 0) break
      if (creditor.cents <= 0) continue
      const cents = Math.min(debtor.cents, creditor.cents)
      transfers.push({ fromUid: debtor.uid, toUid: creditor.uid, amount: cents / 100 })
      debtor.cents -= cents
      creditor.cents -= cents
    }
  }
  return transfers
}
