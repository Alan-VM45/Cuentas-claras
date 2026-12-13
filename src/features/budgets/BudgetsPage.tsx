import { useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { useCategories, useTransactions } from '../transactions/transactionHooks'
import { useBudgets, useDeleteBudget, useSaveBudget } from './budgetHooks'
import { currency, currentMonthTransactions } from '../dashboard/dashboardUtils'
import { useAppSecurity } from '../settings/AppSecurityProvider'
import { privateDisplay } from '../settings/privacyUtils'

function currentMonth(): string {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function BudgetsPage() {
  const { user } = useAuth()
  const { privacyHidden } = useAppSecurity()
  const householdId = user?.householdId ?? ''
  const budgetsQuery = useBudgets(householdId)
  const categoriesQuery = useCategories(householdId)
  const transactionsQuery = useTransactions(householdId)
  const save = useSaveBudget(householdId)
  const remove = useDeleteBudget(householdId)
  const [month, setMonth] = useState(currentMonth())
  const [limits, setLimits] = useState<Record<string, string>>({})
  const monthTransactions = currentMonthTransactions(transactionsQuery.data ?? [], month)
  const spending = useMemo(() => {
    const totals = new Map<string, number>()
    for (const transaction of monthTransactions) {
      if (transaction.type === 'expense') {
        totals.set(transaction.categoryId, (totals.get(transaction.categoryId) ?? 0) + transaction.amount)
      }
    }
    return totals
  }, [monthTransactions])
  const isLoading = budgetsQuery.isPending || categoriesQuery.isPending || transactionsQuery.isPending
  const error = budgetsQuery.error ?? categoriesQuery.error ?? transactionsQuery.error

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-8 pt-6 sm:px-6 sm:pt-10">
      <p className="text-sm font-semibold text-teal-800">Cuidá el gasto del hogar</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Presupuestos</h1>
      <label className="mt-5 block max-w-xs text-sm font-semibold text-slate-700">
        Mes
        <input className="form-input" type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
      </label>
      {isLoading ? <p role="status" className="py-12 text-center font-semibold text-slate-600">Cargando presupuestos…</p> : error ? (
        <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error.message}</p>
      ) : (
        <div className="mt-5 space-y-4">
          {(categoriesQuery.data ?? []).map((category) => {
            const budget = budgetsQuery.data?.find((item) => item.categoryId === category.id)
            const spent = spending.get(category.id) ?? 0
            const limit = budget?.monthlyLimit ?? 0
            const percent = limit > 0 ? (spent / limit) * 100 : 0
            const alert = percent > 100
              ? 'Superaste el presupuesto de esta categoría.'
              : percent >= 80
                ? 'Llegaste al 80% de este presupuesto.'
                : null
            const inputValue = limits[category.id] ?? (budget ? String(budget.monthlyLimit) : '')
            return (
              <section key={category.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <i className="h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />
                    <h2 className="truncate text-lg font-extrabold">{category.name}</h2>
                  </div>
                  <strong className="shrink-0 text-sm tabular-nums">{privateDisplay(currency.format(spent), privacyHidden)}{limit > 0 ? ` / ${privateDisplay(currency.format(limit), privacyHidden)}` : ''}</strong>
                </div>
                {limit > 0 ? (
                  <>
                    <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={`Presupuesto ${category.name}`} aria-valuenow={privacyHidden ? 0 : Math.min(percent, 100)} aria-valuemin={0} aria-valuemax={100}>
                      {!privacyHidden && <div className={`h-full rounded-full transition-all ${percent > 100 ? 'bg-red-600' : percent >= 80 ? 'bg-amber-500' : 'bg-teal-600'}`} style={{ width: `${Math.min(percent, 100)}%` }} />}
                    </div>
                    <p className={`mt-2 text-sm font-semibold ${percent >= 80 ? 'text-amber-800' : 'text-slate-600'}`}>
                      {privacyHidden ? '••••' : alert ?? `${Math.round(percent)}% del límite`}
                    </p>
                  </>
                ) : <p className="mt-2 text-sm text-slate-600">Todavía no tiene un límite mensual.</p>}
                <form
                  className="mt-4 flex flex-wrap gap-2"
                  onSubmit={(event) => {
                    event.preventDefault()
                    const monthlyLimit = Number(inputValue)
                    if (!Number.isFinite(monthlyLimit) || monthlyLimit <= 0) return
                    save.mutate({ categoryId: category.id, monthlyLimit })
                  }}
                >
                  <label className="sr-only" htmlFor={`budget-${category.id}`}>Límite mensual de {category.name}</label>
                  <input id={`budget-${category.id}`} className="form-input !mt-0 min-w-0 flex-1" type={privacyHidden ? 'password' : 'number'} inputMode="decimal" min="0.01" step="0.01" required value={inputValue} onChange={(event) => setLimits({ ...limits, [category.id]: event.target.value })} placeholder="Límite mensual" />
                  <button className="primary-button" disabled={save.isPending}>{save.isPending ? 'Guardando…' : budget ? 'Actualizar' : 'Definir límite'}</button>
                  {budget && <button type="button" className="secondary-button" disabled={remove.isPending} onClick={() => remove.mutate(category.id)}>Quitar</button>}
                </form>
              </section>
            )
          })}
        </div>
      )}
      {(save.error || remove.error) && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{save.error?.message ?? remove.error?.message}</p>}
    </main>
  )
}
