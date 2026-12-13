import type { Account, InstallmentPlan, RecurringExpense, Transaction } from '../../types'

export interface ProjectionPoint {
  month: string
  balance: number
  recurringIncome: number
  recurringExpenses: number
  installmentExpenses: number
  variableExpenses: number
}

export interface VariableCategoryAverage {
  categoryId: string
  average: number
}

function monthIndex(key: string): number {
  const [year, month] = key.split('-').map(Number)
  return year * 12 + month - 1
}

function keyForIndex(index: number): string {
  const year = Math.floor(index / 12)
  const month = index % 12 + 1
  return `${year}-${String(month).padStart(2, '0')}`
}

export function calculateProjection(
  accounts: Account[],
  transactions: Transaction[],
  recurring: RecurringExpense[],
  plans: InstallmentPlan[],
  horizon: number,
  currentMonth: string,
): { points: ProjectionPoint[]; categoryAverages: VariableCategoryAverage[] } {
  const closedMonths = [1, 2, 3].map((offset) => keyForIndex(monthIndex(currentMonth) - offset))
  const monthlyCategoryTotals = new Map<string, number>()
  for (const transaction of transactions) {
    if (
      transaction.type !== 'expense'
      || transaction.recurringId
      || transaction.installmentPlanId
      || !closedMonths.includes(transaction.date.slice(0, 7))
    ) continue
    monthlyCategoryTotals.set(
      transaction.categoryId,
      (monthlyCategoryTotals.get(transaction.categoryId) ?? 0) + transaction.amount / 3,
    )
  }
  const categoryAverages = [...monthlyCategoryTotals.entries()]
    .map(([categoryId, average]) => ({ categoryId, average }))
    .sort((a, b) => b.average - a.average)
  const variableExpenses = categoryAverages.reduce((sum, item) => sum + item.average, 0)
  const recurringIncome = recurring
    .filter((item) => item.type === 'income')
    .reduce((sum, item) => sum + item.amount, 0)
  const recurringExpenses = recurring
    .filter((item) => item.type === 'expense')
    .reduce((sum, item) => sum + item.amount, 0)
  let balance = accounts
    .filter((account) => !account.archived)
    .reduce((sum, account) => sum + account.initialBalance, 0)
    + transactions.reduce(
      (sum, transaction) => sum + (transaction.type === 'income' ? transaction.amount : -transaction.amount),
      0,
    )
  const currentIndex = monthIndex(currentMonth)
  const points: ProjectionPoint[] = []

  for (let offset = 1; offset <= horizon; offset += 1) {
    const month = keyForIndex(currentIndex + offset)
    const monthIndexForPlan = monthIndex(month)
    const installmentExpenses = plans.reduce((sum, plan) => {
      const start = monthIndex(plan.startMonth)
      const installmentNumber = monthIndexForPlan - start
      return installmentNumber >= 0 && installmentNumber < plan.installments
        ? sum + Math.round((plan.totalAmount / plan.installments) * 100) / 100
        : sum
    }, 0)
    balance += recurringIncome - recurringExpenses - variableExpenses - installmentExpenses
    points.push({
      month,
      balance,
      recurringIncome,
      recurringExpenses,
      installmentExpenses,
      variableExpenses,
    })
  }

  return { points, categoryAverages }
}
