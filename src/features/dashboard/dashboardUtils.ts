import type { Account, Category, Transaction } from '../../types'

export const currency = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
})

export function localMonth(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function monthLabel(key: string): string {
  const [year, month] = key.split('-').map(Number)
  return new Intl.DateTimeFormat('es-AR', { month: 'short' }).format(new Date(year, month - 1, 1))
}

export function sumByType(transactions: Transaction[], type: Transaction['type']): number {
  return transactions.reduce((sum, item) => sum + (item.type === type ? item.amount : 0), 0)
}

export function currentMonthTransactions(transactions: Transaction[], month = localMonth()): Transaction[] {
  return transactions.filter((item) => item.date.slice(0, 7) === month)
}

export function categorySpend(
  transactions: Transaction[],
  categories: Category[],
): Array<{ name: string; amount: number; color: string }> {
  const totals = new Map<string, number>()
  for (const transaction of transactions) {
    if (transaction.type === 'expense') {
      totals.set(transaction.categoryId, (totals.get(transaction.categoryId) ?? 0) + transaction.amount)
    }
  }
  return [...totals.entries()]
    .map(([id, amount]) => {
      const category = categories.find((item) => item.id === id)
      return { name: category?.name ?? 'Sin categoría', amount, color: category?.color ?? '#94a3b8' }
    })
    .sort((a, b) => b.amount - a.amount)
}

export function cardSpend(
  transactions: Transaction[],
  accounts: Account[],
): Array<{ name: string; amount: number }> {
  const cardAccounts = new Map(accounts.filter((item) => item.type === 'card').map((item) => [item.id, item.name]))
  const totals = new Map<string, number>()
  for (const transaction of transactions) {
    if (transaction.type === 'expense' && cardAccounts.has(transaction.accountId)) {
      totals.set(transaction.accountId, (totals.get(transaction.accountId) ?? 0) + transaction.amount)
    }
  }
  return [...totals.entries()]
    .map(([id, amount]) => ({ name: cardAccounts.get(id) ?? 'Tarjeta', amount }))
    .sort((a, b) => b.amount - a.amount)
}
