import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { useAccounts } from '../accounts/accountHooks'
import { useCategories, useTransactions } from '../transactions/transactionHooks'
import { currency } from '../dashboard/dashboardUtils'
import type { RecurringExpense, TransactionType } from '../../types'
import { useDeleteRecurring, useRecurring, useRegisterRecurring, useSaveRecurring } from './recurringHooks'
import { useAppSecurity } from '../settings/AppSecurityProvider'
import { privateDisplay } from '../settings/privacyUtils'

function currentMonth(): string {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function RecurringPage() {
  const { user } = useAuth()
  const { privacyHidden } = useAppSecurity()
  const householdId = user?.householdId ?? ''
  const recurringQuery = useRecurring(householdId)
  const accountsQuery = useAccounts(householdId)
  const categoriesQuery = useCategories(householdId)
  const transactionsQuery = useTransactions(householdId)
  const save = useSaveRecurring(householdId)
  const remove = useDeleteRecurring(householdId)
  const register = useRegisterRecurring(householdId)
  const [editing, setEditing] = useState<RecurringExpense | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [type, setType] = useState<TransactionType>('expense')
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [dayOfMonth, setDayOfMonth] = useState('1')
  const accounts = (accountsQuery.data ?? []).filter((item) => !item.archived)
  const categories = categoriesQuery.data ?? []

  function resetForm() {
    setEditing(null)
    setFormOpen(false)
    setName('')
    setAmount('')
    setType('expense')
    setAccountId('')
    setCategoryId('')
    setDayOfMonth('1')
  }

  function editItem(item: RecurringExpense) {
    setEditing(item)
    setFormOpen(true)
    setName(item.note ?? '')
    setAmount(String(item.amount))
    setType(item.type)
    setAccountId(item.accountId)
    setCategoryId(item.categoryId)
    setDayOfMonth(String(item.dayOfMonth))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsedAmount = Number(amount)
    const parsedDay = Number(dayOfMonth)
    if (!name.trim() || parsedAmount <= 0 || !Number.isFinite(parsedAmount) || parsedDay < 1 || parsedDay > 31) return
    save.mutate(
      {
        id: editing?.id,
        input: {
          accountId,
          categoryId,
          amount: parsedAmount,
          type,
          dayOfMonth: parsedDay,
          note: name.trim(),
        },
      },
      { onSuccess: resetForm },
    )
  }

  const loading = recurringQuery.isPending || accountsQuery.isPending || categoriesQuery.isPending || transactionsQuery.isPending
  const error = recurringQuery.error ?? accountsQuery.error ?? categoriesQuery.error ?? transactionsQuery.error

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-8 pt-6 sm:px-6 sm:pt-10">
      <p className="text-sm font-semibold text-teal-800">Servicios, suscripciones y gastos fijos</p>
      <div className="mt-1 flex items-end justify-between gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight">Gastos recurrentes</h1>
        <button className="primary-button shrink-0" onClick={() => formOpen ? resetForm() : setFormOpen(true)}>+ Agregar</button>
      </div>

      {formOpen && (
        <form className="mt-5 space-y-3 rounded-2xl border border-slate-200 bg-white p-5" onSubmit={submit}>
          <h2 className="text-xl font-extrabold">{editing ? 'Editar recurrente' : 'Nuevo recurrente'}</h2>
          <label className="block text-sm font-semibold text-slate-700">Nombre / nota<input className="form-input" required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="Ej. Internet" /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-semibold text-slate-700">Monto<input className="form-input" type={privacyHidden ? 'password' : 'number'} inputMode="decimal" min="0.01" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
            <label className="text-sm font-semibold text-slate-700">Día del mes<input className="form-input" type="number" min="1" max="31" required value={dayOfMonth} onChange={(event) => setDayOfMonth(event.target.value)} /></label>
            <label className="text-sm font-semibold text-slate-700">Tipo<select className="form-input" value={type} onChange={(event) => setType(event.target.value as TransactionType)}><option value="expense">Gasto</option><option value="income">Ingreso</option></select></label>
            <label className="text-sm font-semibold text-slate-700">Cuenta<select className="form-input" required value={accountId || accounts[0]?.id || ''} onChange={(event) => setAccountId(event.target.value)}>{accounts.map((account) => <option key={account.id} value={account.id}>{privateDisplay(account.name, privacyHidden)}</option>)}</select></label>
          </div>
          <label className="block text-sm font-semibold text-slate-700">Categoría<select className="form-input" required value={categoryId || categories[0]?.id || ''} onChange={(event) => setCategoryId(event.target.value)}>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
          {save.error && <p role="alert" className="text-sm text-red-800">{save.error.message}</p>}
          <div className="flex gap-3"><button className="primary-button flex-1" disabled={save.isPending || !accounts.length || !categories.length}>{save.isPending ? 'Guardando…' : 'Guardar'}</button><button type="button" className="secondary-button" onClick={resetForm}>Cancelar</button></div>
        </form>
      )}

      {loading ? <p role="status" className="py-12 text-center font-semibold text-slate-600">Cargando gastos fijos…</p> : error ? (
        <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error.message}</p>
      ) : recurringQuery.data?.length ? (
        <ul className="mt-5 space-y-3">
          {recurringQuery.data.map((item) => {
            const alreadyRegistered = (transactionsQuery.data ?? []).some(
              (transaction) => transaction.recurringId === item.id && transaction.date.slice(0, 7) === currentMonth(),
            )
            return (
              <li key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h2 className="text-lg font-extrabold">{privateDisplay(item.note || 'Gasto fijo', privacyHidden)}</h2><p className="mt-1 text-sm text-slate-600">Día {item.dayOfMonth} · {privateDisplay((accountsQuery.data ?? []).find((account) => account.id === item.accountId)?.name ?? 'Cuenta', privacyHidden)} · {categories.find((category) => category.id === item.categoryId)?.name ?? 'Categoría'}</p></div>
                  <strong className="text-lg">{privacyHidden ? '' : item.type === 'expense' ? '−' : '+'}{privateDisplay(currency.format(item.amount), privacyHidden)}</strong>
                </div>
                <div className="mt-3 flex flex-wrap gap-3 text-sm font-semibold">
                  <button className="text-teal-800 hover:underline" onClick={() => editItem(item)}>Editar</button>
                  <button className="text-slate-600 hover:text-red-700" disabled={remove.isPending} onClick={() => {
                    if (window.confirm(`¿Eliminar "${item.note ?? 'este recurrente'}"?`)) remove.mutate(item.id)
                  }}>Eliminar</button>
                  <button
                    className="ml-auto rounded-lg bg-teal-50 px-3 py-2 text-teal-900 hover:bg-teal-100"
                    disabled={register.isPending || alreadyRegistered}
                    onClick={() => register.mutate({ id: item.id, uid: user?.uid ?? '', month: currentMonth() })}
                  >
                    {alreadyRegistered ? 'Ya registrado este mes' : register.isPending ? 'Registrando…' : 'Registrar este mes'}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      ) : <p className="mt-5 rounded-2xl border-2 border-dashed border-slate-300 p-10 text-center text-slate-600">Todavía no hay gastos recurrentes. Agregá luz, gas, internet u otros pagos fijos.</p>}
      {(remove.error || register.error) && <p role="alert" className="mt-4 text-sm text-red-800">{remove.error?.message ?? register.error?.message}</p>}
    </main>
  )
}
