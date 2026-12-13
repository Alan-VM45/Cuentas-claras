import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { useAccounts } from '../accounts/accountHooks'
import { useCategories, useTransactions } from '../transactions/transactionHooks'
import { useCreateInstallmentPlan, useInstallmentPlans, useMaterializeInstallments } from './cardHooks'
import { currency } from '../dashboard/dashboardUtils'
import { useAppSecurity } from '../settings/AppSecurityProvider'
import { privateDisplay } from '../settings/privacyUtils'

function monthString(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function dateWithDay(year: number, monthIndex: number, day: number): Date {
  const maxDay = new Date(year, monthIndex + 1, 0).getDate()
  return new Date(year, monthIndex, Math.min(day, maxDay))
}

function cardCycle(closingDay: number, dueDay: number, now: Date): { start: Date; end: Date; due: Date } {
  const closingMonth = now.getDate() <= closingDay ? now.getMonth() : now.getMonth() + 1
  const closingYear = now.getFullYear() + Math.floor(closingMonth / 12)
  const end = dateWithDay(closingYear, closingMonth % 12, closingDay)
  const previous = dateWithDay(closingYear, closingMonth % 12 - 1, closingDay)
  const start = new Date(previous)
  start.setDate(start.getDate() + 1)

  let dueYear = now.getFullYear()
  let dueMonth = now.getMonth()
  const dueCandidate = dateWithDay(dueYear, dueMonth, dueDay)
  if (dueCandidate < now) dueMonth += 1
  dueYear += Math.floor(dueMonth / 12)
  dueMonth %= 12
  const due = dateWithDay(dueYear, dueMonth, dueDay)
  return { start, end, due }
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function CardsPage() {
  const { user } = useAuth()
  const { privacyHidden } = useAppSecurity()
  const householdId = user?.householdId ?? ''
  const accountsQuery = useAccounts(householdId)
  const categoriesQuery = useCategories(householdId)
  const transactionsQuery = useTransactions(householdId)
  const plansQuery = useInstallmentPlans(householdId)
  const createPlan = useCreateInstallmentPlan(householdId)
  const materialize = useMaterializeInstallments(householdId)
  const [accountId, setAccountId] = useState('')
  const [description, setDescription] = useState('')
  const [totalAmount, setTotalAmount] = useState('')
  const [installments, setInstallments] = useState('3')
  const [startMonth, setStartMonth] = useState(monthString(new Date()))
  const [categoryId, setCategoryId] = useState('')
  const cards = (accountsQuery.data ?? []).filter((account) => !account.archived && account.type === 'card')

  useEffect(() => {
    if (plansQuery.data && plansQuery.data.length > 0 && user?.uid) {
      materialize.mutate({ plans: plansQuery.data, uid: user.uid })
    }
  }, [plansQuery.data, user?.uid, materialize.mutate])

  const cardCycles = useMemo(() => {
    const now = new Date()
    return cards.map((account) => {
      const cycle = cardCycle(account.closingDay ?? 20, account.dueDay ?? 10, now)
      const start = dateKey(cycle.start)
      const end = dateKey(cycle.end)
      const amount = (transactionsQuery.data ?? [])
        .filter((transaction) =>
          transaction.type === 'expense'
          && transaction.accountId === account.id
          && transaction.date >= start
          && transaction.date <= end,
        )
        .reduce((sum, transaction) => sum + transaction.amount, 0)
      return { account, cycle, amount }
    })
  }, [cards, transactionsQuery.data])

  function submitPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const total = Number(totalAmount)
    const count = Number(installments)
    if (!Number.isFinite(total) || total <= 0 || count < 1 || count > 48 || !Number.isInteger(count)) return
    createPlan.mutate(
      { accountId, description: description.trim(), totalAmount: total, installments: count, startMonth, categoryId },
      { onSuccess: () => { setDescription(''); setTotalAmount('') } },
    )
  }

  const isLoading = accountsQuery.isPending || categoriesQuery.isPending || transactionsQuery.isPending || plansQuery.isPending
  const error = accountsQuery.error ?? categoriesQuery.error ?? transactionsQuery.error ?? plansQuery.error

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-8 pt-6 sm:px-6 sm:pt-10">
      <p className="text-sm font-semibold text-teal-800">Cierres y vencimientos</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Tarjetas y cuotas</h1>
      {isLoading ? <p role="status" className="py-12 text-center font-semibold text-slate-600">Cargando tarjetas…</p> : error ? (
        <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error.message}</p>
      ) : (
        <>
          {cards.length ? (
            <section className="mt-5 space-y-3">
              {cardCycles.map(({ account, cycle, amount }) => (
                <article key={account.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-xl font-extrabold">{privateDisplay(account.name, privacyHidden)}</h2>
                    <span className="rounded-lg bg-teal-50 px-3 py-1 text-sm font-bold text-teal-800">💳 Tarjeta</span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-600">Ciclo actual</p><p className="mt-1 font-bold">{dateKey(cycle.start)} – {dateKey(cycle.end)}</p></div>
                    <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-600">Gastos del ciclo</p><p className="mt-1 text-lg font-extrabold">{privateDisplay(currency.format(amount), privacyHidden)}</p></div>
                    <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-600">Cierre</p><p className="mt-1 font-bold">Día {account.closingDay ?? 20}</p></div>
                    <div className="rounded-xl bg-amber-50 p-3"><p className="text-xs font-semibold text-amber-800">Próximo vencimiento</p><p className="mt-1 font-bold">{dateKey(cycle.due)}</p></div>
                  </div>
                </article>
              ))}
            </section>
          ) : (
            <p className="mt-5 rounded-2xl border-2 border-dashed border-slate-300 p-7 text-center text-slate-600">Todavía no hay tarjetas. Creá una cuenta de tipo Tarjeta y agregá cierre y vencimiento.</p>
          )}

          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-xl font-extrabold">Plan de cuotas</h2>
            <p className="mt-1 text-sm text-slate-600">La app registra automáticamente los cargos de los meses transcurridos y evita duplicarlos.</p>
            {cards.length === 0 || (categoriesQuery.data ?? []).length === 0 ? (
              <p className="mt-4 text-sm font-semibold text-amber-800">Necesitás una tarjeta y una categoría para crear un plan.</p>
            ) : (
              <form className="mt-4 space-y-3" onSubmit={submitPlan}>
                <label className="block text-sm font-semibold text-slate-700">Descripción<input className="form-input" required maxLength={80} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Ej. Heladera" /></label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm font-semibold text-slate-700">Tarjeta<select className="form-input" required value={accountId || cards[0]?.id || ''} onChange={(event) => setAccountId(event.target.value)}>{cards.map((card) => <option key={card.id} value={card.id}>{privateDisplay(card.name, privacyHidden)}</option>)}</select></label>
                  <label className="text-sm font-semibold text-slate-700">Categoría<select className="form-input" required value={categoryId || categoriesQuery.data?.[0]?.id || ''} onChange={(event) => setCategoryId(event.target.value)}>{categoriesQuery.data?.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
                  <label className="text-sm font-semibold text-slate-700">Monto total<input className="form-input" type={privacyHidden ? 'password' : 'number'} inputMode="decimal" min="0.01" step="0.01" required value={totalAmount} onChange={(event) => setTotalAmount(event.target.value)} /></label>
                  <label className="text-sm font-semibold text-slate-700">Cantidad de cuotas<input className="form-input" type="number" min="1" max="48" required value={installments} onChange={(event) => setInstallments(event.target.value)} /></label>
                </div>
                <label className="block text-sm font-semibold text-slate-700">Mes de la primera cuota<input className="form-input" type="month" required value={startMonth} onChange={(event) => setStartMonth(event.target.value)} /></label>
                {createPlan.error && <p role="alert" className="text-sm text-red-800">{createPlan.error.message}</p>}
                {materialize.error && <p role="alert" className="text-sm text-red-800">No se pudieron generar las cuotas: {materialize.error.message}</p>}
                <button className="primary-button w-full" disabled={createPlan.isPending}>{createPlan.isPending ? 'Guardando…' : 'Crear plan'}</button>
              </form>
            )}
          </section>

          <section className="mt-6">
            <h2 className="text-xl font-extrabold">Planes activos</h2>
            {(plansQuery.data ?? []).length === 0 ? <p className="mt-2 text-sm text-slate-600">Todavía no hay planes de cuotas.</p> : (
              <ul className="mt-3 space-y-3">
                {plansQuery.data?.map((plan) => (
                  <li key={plan.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="flex justify-between gap-3"><strong>{plan.description}</strong><span className="font-bold">{plan.installments} cuotas</span></div>
                    <p className="mt-1 text-sm text-slate-600">{privateDisplay((accountsQuery.data ?? []).find((item) => item.id === plan.accountId)?.name ?? 'Tarjeta', privacyHidden)} · {plan.startMonth} · {privateDisplay(currency.format(plan.totalAmount / plan.installments), privacyHidden)} por cuota</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  )
}
