import { Link } from 'react-router-dom'
import { useAccounts } from '../accounts/accountHooks'
import { useAuth } from '../auth/AuthProvider'
import { useCategories, useTransactions } from '../transactions/transactionHooks'
import { useBudgets } from '../budgets/budgetHooks'
import { useReminders } from '../reminders/reminderHooks'
import type { Account } from '../../types'
import { currency, currentMonthTransactions, sumByType } from './dashboardUtils'
import { useAppSecurity } from '../settings/AppSecurityProvider'
import { privateDisplay } from '../settings/privacyUtils'

export function useDashboardQueries() {
  const { user } = useAuth()
  const householdId = user?.householdId ?? ''
  return {
    user,
    accounts: useAccounts(householdId),
    categories: useCategories(householdId),
    transactions: useTransactions(householdId),
  }
}

function Loading({ label }: { label: string }) {
  return <div role="status" className="py-12 text-center font-semibold text-slate-600">Cargando {label}…</div>
}

function LoadError({ message }: { message: string }) {
  return <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm font-medium text-red-800">No se pudieron cargar los datos: {message}</p>
}

function BalanceCard({ account, privacyHidden }: { account: Account & { currentBalance: number }; privacyHidden: boolean }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
      <span className="min-w-0 truncate font-semibold">{privateDisplay(account.name, privacyHidden)}</span>
      <strong className="shrink-0 tabular-nums">{privateDisplay(currency.format(account.currentBalance), privacyHidden)}</strong>
    </li>
  )
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function DashboardPage() {
  const { user, accounts, categories, transactions } = useDashboardQueries()
  const { privacyHidden } = useAppSecurity()
  const budgets = useBudgets(user?.householdId ?? '')
  const reminders = useReminders(user?.householdId ?? '')
  const isLoading = accounts.isPending || categories.isPending || transactions.isPending || budgets.isPending || reminders.isPending
  const error = accounts.error ?? categories.error ?? transactions.error ?? budgets.error ?? reminders.error
  const monthTransactions = currentMonthTransactions(transactions.data ?? [])
  const income = sumByType(monthTransactions, 'income')
  const expenses = sumByType(monthTransactions, 'expense')
  const accountList = (accounts.data ?? []).filter((item) => !item.archived)
  const totalBalance = accountList.reduce((sum, account) => sum + account.currentBalance, 0)
  const categoryNames = new Map((categories.data ?? []).map((category) => [category.id, category.name]))
  const budgetAlerts = (budgets.data ?? []).flatMap((budget) => {
    const category = categories.data?.find((item) => item.id === budget.categoryId)
    const spent = monthTransactions
      .filter((transaction) => transaction.type === 'expense' && transaction.categoryId === budget.categoryId)
      .reduce((sum, transaction) => sum + transaction.amount, 0)
    const percent = (spent / budget.monthlyLimit) * 100
    return percent >= 80
      ? [{ category: category?.name ?? 'Categoría', spent, limit: budget.monthlyLimit, exceeded: percent > 100 }]
      : []
  })
  const today = new Date()
  const todayKey = dateKey(today)
  const nextWeek = new Date(today)
  nextWeek.setDate(nextWeek.getDate() + 7)
  const nextWeekKey = dateKey(nextWeek)
  const upcomingReminders = (reminders.data ?? []).filter(
    (reminder) => !reminder.done && reminder.date >= todayKey && reminder.date <= nextWeekKey,
  )

  if (isLoading) return <main className="mx-auto max-w-3xl px-4 py-8"><Loading label="tu resumen" /></main>
  if (error) return <main className="mx-auto max-w-3xl px-4 py-8"><LoadError message={error.message} /></main>

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-8 pt-6 sm:px-6 sm:pt-10">
      <p className="text-sm font-semibold text-teal-800">{new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(new Date())}</p>
      <div className="mt-1 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Hola, {user?.name}</h1>
          <p className="mt-1 text-slate-600">Así están las cuentas de tu hogar.</p>
        </div>
        <Link className="primary-button flex shrink-0 items-center" to="/gastos">+ Gasto</Link>
      </div>

      <section aria-label="Resumen del mes" className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-emerald-50 p-4">
          <p className="text-sm font-semibold text-emerald-800">Ingresos</p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-emerald-900">{privateDisplay(currency.format(income), privacyHidden)}</p>
        </div>
        <div className="rounded-2xl bg-rose-50 p-4">
          <p className="text-sm font-semibold text-rose-800">Gastos</p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-rose-900">{privateDisplay(currency.format(expenses), privacyHidden)}</p>
        </div>
        <div className="rounded-2xl bg-teal-50 p-4">
          <p className="text-sm font-semibold text-teal-800">Queda este mes</p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-teal-900">{privateDisplay(currency.format(income - expenses), privacyHidden)}</p>
        </div>
      </section>

      <section className="mt-6 rounded-2xl bg-slate-900 p-5 text-white">
        <p className="text-sm font-semibold text-slate-300">Saldo actual total</p>
        <p className="mt-1 text-3xl font-extrabold tabular-nums">{privateDisplay(currency.format(totalBalance), privacyHidden)}</p>
      </section>

      <section className="mt-6 grid gap-5 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold">Saldos por cuenta</h2>
            <Link className="text-sm font-bold text-teal-800" to="/cuentas">Ver todas</Link>
          </div>
          {accountList.length === 0 ? (
            <p className="mt-4 text-sm text-slate-600">Agregá una cuenta para ver los saldos.</p>
          ) : (
            <ul className="mt-4 space-y-2">{accountList.map((account) => <BalanceCard key={account.id} account={account} privacyHidden={privacyHidden} />)}</ul>
          )}
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold">Últimos movimientos</h2>
            <Link className="text-sm font-bold text-teal-800" to="/gastos">Ver todos</Link>
          </div>
          {transactions.data?.length ? (
            <ul className="mt-4 space-y-3">
              {transactions.data.slice(0, 5).map((transaction) => (
                <li key={transaction.id} className="flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    <strong className="block truncate">{transaction.note ? privateDisplay(transaction.note, privacyHidden) : categoryNames.get(transaction.categoryId) || 'Movimiento'}</strong>
                    <small className="text-slate-500">{transaction.date}</small>
                  </span>
                  <strong className={`shrink-0 tabular-nums ${transaction.type === 'income' ? 'text-emerald-700' : ''}`}>
                    {transaction.type === 'expense' ? (privacyHidden ? '' : '−') : (privacyHidden ? '' : '+')}{privateDisplay(currency.format(transaction.amount), privacyHidden)}
                  </strong>
                </li>
              ))}
            </ul>
          ) : <p className="mt-4 text-sm text-slate-600">Todavía no hay movimientos.</p>}
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
        <h2 className="text-xl font-extrabold text-amber-950">Avisos del hogar</h2>
        {budgetAlerts.length || upcomingReminders.length ? (
          <ul className="mt-3 space-y-2">
            {budgetAlerts.map((alert) => (
              <li key={alert.category} className="text-sm text-amber-950">
                {privacyHidden ? '••••' : <><strong>{alert.category}:</strong> {alert.exceeded ? 'presupuesto superado' : 'llegaste al 80%'} ({currency.format(alert.spent)} de {currency.format(alert.limit)}).</>}
              </li>
            ))}
            {upcomingReminders.map((reminder) => (
              <li key={reminder.id} className="text-sm text-amber-950">
                <strong>{reminder.title}</strong> vence el {reminder.date}.
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-amber-900">No hay presupuestos cerca del límite ni vencimientos próximos.</p>}
      </section>
    </main>
  )
}
