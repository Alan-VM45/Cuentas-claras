import { useMemo, useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAccounts } from '../accounts/accountHooks'
import { useAuth } from '../auth/AuthProvider'
import { useCategories, useTransactions } from '../transactions/transactionHooks'
import { useInstallmentPlans } from '../cards/cardHooks'
import { currency, monthLabel } from '../dashboard/dashboardUtils'
import { useRecurring } from '../recurring/recurringHooks'
import { calculateProjection } from './projectionUtils'
import { useAppSecurity } from '../settings/AppSecurityProvider'
import { privateDisplay } from '../settings/privacyUtils'

function currentMonth(): string {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function ProjectionPage() {
  const { user } = useAuth()
  const { privacyHidden } = useAppSecurity()
  const householdId = user?.householdId ?? ''
  const accounts = useAccounts(householdId)
  const transactions = useTransactions(householdId)
  const recurring = useRecurring(householdId)
  const plans = useInstallmentPlans(householdId)
  const categories = useCategories(householdId)
  const [horizon, setHorizon] = useState<3 | 6 | 12>(6)
  const isLoading = accounts.isPending || transactions.isPending || recurring.isPending || plans.isPending || categories.isPending
  const error = accounts.error ?? transactions.error ?? recurring.error ?? plans.error ?? categories.error
  const forecast = useMemo(
    () => calculateProjection(
      accounts.data ?? [],
      transactions.data ?? [],
      recurring.data ?? [],
      plans.data ?? [],
      horizon,
      currentMonth(),
    ),
    [accounts.data, transactions.data, recurring.data, plans.data, horizon],
  )
  const categoryNames = new Map((categories.data ?? []).map((category) => [category.id, category.name]))
  const projectedBalance = forecast.points.at(-1)?.balance ?? 0
  const monthlyRecurringIncome = (recurring.data ?? []).filter((item) => item.type === 'income').reduce((sum, item) => sum + item.amount, 0)
  const monthlyRecurringExpenses = (recurring.data ?? []).filter((item) => item.type === 'expense').reduce((sum, item) => sum + item.amount, 0)

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-8 pt-6 sm:px-6 sm:pt-10">
      <p className="text-sm font-semibold text-teal-800">Una estimación para planificar</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Proyección</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">Saldo actual + recurrentes + cuotas planificadas − promedio de gastos variables de los últimos 3 meses cerrados.</p>

      {isLoading ? <p role="status" className="py-12 text-center font-semibold text-slate-600">Calculando proyección…</p> : error ? (
        <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error.message}</p>
      ) : (
        <>
          <div className="mt-5 flex gap-2" role="group" aria-label="Horizonte de proyección">
            {([3, 6, 12] as const).map((months) => (
              <button key={months} className={horizon === months ? 'primary-button flex-1' : 'secondary-button flex-1'} aria-pressed={horizon === months} onClick={() => setHorizon(months)}>
                {months} meses
              </button>
            ))}
          </div>

          <section className="mt-5 rounded-2xl bg-slate-900 p-5 text-white">
            <p className="text-sm font-semibold text-slate-300">Saldo estimado en {horizon} meses</p>
            <p className="mt-1 text-3xl font-extrabold tabular-nums">{privateDisplay(currency.format(projectedBalance), privacyHidden)}</p>
            <p className="mt-2 text-sm text-slate-300">No es una garantía: es una proyección basada en los datos cargados.</p>
          </section>

          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <h2 className="text-lg font-extrabold">Evolución estimada</h2>
            <div className="mt-4 h-64 min-w-0">
              {privacyHidden ? <div className="grid h-full place-items-center rounded-xl bg-slate-50 text-3xl font-bold tracking-widest text-slate-500" aria-label="Proyección oculta por privacidad">••••</div> : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={forecast.points.map((point) => ({ ...point, monthLabel: monthLabel(point.month) }))} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="monthLabel" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(value) => currency.format(Number(value))} />
                  <Line type="monotone" dataKey="balance" name="Saldo estimado" stroke="#0f766e" strokeWidth={3} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
              )}
            </div>
          </section>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-emerald-50 p-4"><p className="text-sm font-semibold text-emerald-800">Ingresos fijos / mes</p><p className="mt-1 text-xl font-extrabold">{privateDisplay(currency.format(monthlyRecurringIncome), privacyHidden)}</p></div>
            <div className="rounded-2xl bg-rose-50 p-4"><p className="text-sm font-semibold text-rose-800">Gastos fijos / mes</p><p className="mt-1 text-xl font-extrabold">{privateDisplay(currency.format(monthlyRecurringExpenses), privacyHidden)}</p></div>
            <div className="rounded-2xl bg-amber-50 p-4"><p className="text-sm font-semibold text-amber-900">Variable promedio / mes</p><p className="mt-1 text-xl font-extrabold">{privateDisplay(currency.format(forecast.points[0]?.variableExpenses ?? 0), privacyHidden)}</p></div>
          </div>

          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-xl font-extrabold">Promedio variable por categoría</h2>
            <p className="mt-1 text-sm text-slate-600">Promedio mensual calculado con los 3 meses cerrados anteriores.</p>
            {forecast.categoryAverages.length ? (
              <ul className="mt-3 divide-y divide-slate-100">
                {forecast.categoryAverages.map((item) => (
                  <li key={item.categoryId} className="flex justify-between gap-3 py-3"><span>{categoryNames.get(item.categoryId) ?? 'Categoría'}</span><strong>{privateDisplay(currency.format(item.average), privacyHidden)} / mes</strong></li>
                ))}
              </ul>
            ) : <p className="mt-3 text-sm text-slate-600">Todavía no hay gastos variables en los meses anteriores.</p>}
          </section>
          {plans.data?.length === 0 && <p className="mt-4 text-sm text-slate-500">Sin cuotas planificadas para los próximos meses.</p>}
        </>
      )}
    </main>
  )
}
