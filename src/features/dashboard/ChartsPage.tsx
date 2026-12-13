import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { cardSpend, categorySpend, currency, currentMonthTransactions, localMonth, monthKey, monthLabel, sumByType } from './dashboardUtils'
import { useDashboardQueries } from './DashboardPages'
import { useAppSecurity } from '../settings/AppSecurityProvider'
import { privateDisplay } from '../settings/privacyUtils'

export function ChartsPage() {
  const { accounts, categories, transactions } = useDashboardQueries()
  const { privacyHidden } = useAppSecurity()
  const [month, setMonth] = useState(localMonth())
  const isLoading = accounts.isPending || categories.isPending || transactions.isPending
  const error = accounts.error ?? categories.error ?? transactions.error
  const chartData = useMemo(() => {
    const allTransactions = transactions.data ?? []
    const selected = currentMonthTransactions(allTransactions, month)
    const chosenCategories = categories.data ?? []
    const chosenAccounts = (accounts.data ?? []).filter((item) => !item.archived)
    const twelveMonths = Array.from({ length: 12 }, (_, index) => {
      const date = new Date()
      date.setDate(1)
      date.setMonth(date.getMonth() - (11 - index))
      const key = monthKey(date)
      const monthItems = currentMonthTransactions(allTransactions, key)
      return {
        month: monthLabel(key),
        ingresos: sumByType(monthItems, 'income'),
        gastos: sumByType(monthItems, 'expense'),
      }
    })
    return {
      twelveMonths,
      categories: categorySpend(selected, chosenCategories),
      cards: cardSpend(selected, chosenAccounts),
    }
  }, [transactions.data, categories.data, accounts.data, month])

  if (isLoading) return <main className="mx-auto max-w-3xl px-4 py-8"><div role="status" className="py-12 text-center font-semibold text-slate-600">Cargando gráficos…</div></main>
  if (error) return <main className="mx-auto max-w-3xl px-4 py-8"><p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm font-medium text-red-800">No se pudieron cargar los datos: {error.message}</p></main>

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-8 pt-6 sm:px-6 sm:pt-10">
      <p className="text-sm font-semibold text-teal-800">Tus finanzas de un vistazo</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Gráficos</h1>
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="text-lg font-extrabold">Ingresos y gastos · últimos 12 meses</h2>
        <div className="mt-4 h-64 min-w-0 sm:h-80">
          {privacyHidden ? <div className="grid h-full place-items-center rounded-xl bg-slate-50 text-3xl font-bold tracking-widest text-slate-500" aria-label="Gráfico oculto por privacidad">••••</div> : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData.twelveMonths} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(value) => currency.format(Number(value))} />
              <Legend />
              <Bar dataKey="ingresos" name="Ingresos" fill="#14b8a6" radius={[4, 4, 0, 0]} />
              <Bar dataKey="gastos" name="Gastos" fill="#f97373" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          )}
        </div>
      </section>

      <label className="mt-6 block max-w-xs text-sm font-semibold text-slate-700">
        Mes a analizar
        <input className="form-input" type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
      </label>

      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="text-lg font-extrabold">Gastos por categoría</h2>
          {chartData.categories.length === 0 ? <p className="py-10 text-center text-sm text-slate-600">Sin gastos en este mes.</p> : (
            <>
              <div className="h-56 min-w-0">
                {privacyHidden ? <div className="grid h-full place-items-center rounded-xl bg-slate-50 text-3xl font-bold tracking-widest text-slate-500" aria-label="Gráfico oculto por privacidad">••••</div> : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart><Pie data={chartData.categories} dataKey="amount" nameKey="name" innerRadius={45} outerRadius={78} paddingAngle={2}>{chartData.categories.map((entry) => <Cell key={entry.name} fill={entry.color} />)}</Pie><Tooltip formatter={(value) => currency.format(Number(value))} /></PieChart>
                </ResponsiveContainer>
                )}
              </div>
              <ul className="space-y-2">{chartData.categories.slice(0, 6).map((item) => <li key={item.name} className="flex justify-between gap-2 text-sm"><span className="flex min-w-0 items-center gap-2 truncate"><i className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />{item.name}</span><strong className="shrink-0">{privateDisplay(currency.format(item.amount), privacyHidden)}</strong></li>)}</ul>
            </>
          )}
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="text-lg font-extrabold">Gastos por tarjeta</h2>
          {chartData.cards.length === 0 ? <p className="py-10 text-center text-sm text-slate-600">Sin gastos en tarjetas este mes.</p> : (
            <div className="mt-4 h-64 min-w-0">
              {privacyHidden ? <div className="grid h-full place-items-center rounded-xl bg-slate-50 text-3xl font-bold tracking-widest text-slate-500" aria-label="Gráfico oculto por privacidad">••••</div> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData.cards} layout="vertical" margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(value) => currency.format(Number(value))} />
                  <Bar dataKey="amount" name="Gasto" fill="#0f766e" radius={[0, 5, 5, 0]} />
                </BarChart>
              </ResponsiveContainer>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
