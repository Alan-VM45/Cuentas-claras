import { useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { useAccounts } from '../accounts/accountHooks'
import { useHouseholdMembers } from '../households/householdHooks'
import type { Category, Transaction, TransactionType } from '../../types'
import { useCategories, useDeleteTransaction, useSaveTransaction, useTransactions } from './transactionHooks'

const currency = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' })
const today = () => new Date().toISOString().slice(0, 10)
const thisMonth = () => today().slice(0, 7)
const fieldClass = 'form-input text-base'

function ErrorMessage({ children }: { children: string }) {
  return <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{children}</p>
}

function TransactionForm({
  transaction,
  initialType,
  categories,
  householdId,
  onClose,
}: {
  transaction: Transaction | null
  initialType: TransactionType
  categories: Category[]
  householdId: string
  onClose: () => void
}) {
  const { user } = useAuth()
  const accountsQuery = useAccounts(householdId)
  const membersQuery = useHouseholdMembers(householdId)
  const mutation = useSaveTransaction(householdId)
  const [form, setForm] = useState({
    amount: transaction ? String(transaction.amount) : '',
    type: transaction?.type ?? initialType,
    categoryId: transaction?.categoryId ?? '',
    accountId: transaction?.accountId ?? '',
    date: transaction?.date ?? today(),
    note: transaction?.note ?? '',
    paidBy: transaction?.paidBy ?? user?.uid ?? '',
    shared: transaction?.shared ?? false,
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(form.amount)
    if (!Number.isFinite(amount) || amount <= 0) return
    const activeAccounts = (accountsQuery.data ?? []).filter((account) => !account.archived)
    const accountId = form.accountId || activeAccounts[0]?.id || ''
    const categoryId = form.categoryId || categories[0]?.id || ''
    if (!accountId || !categoryId) return
    mutation.mutate(
      {
        id: transaction?.id,
        input: {
          amount,
          type: form.type,
          categoryId,
          accountId,
          date: form.date,
          note: form.note.trim(),
          paidBy: form.paidBy,
          shared: form.shared,
          createdBy: transaction?.createdBy ?? user?.uid ?? '',
          receipts: transaction?.receipts ?? [],
          ...(transaction?.installmentPlanId ? { installmentPlanId: transaction.installmentPlanId } : {}),
        },
      },
      { onSuccess: onClose },
    )
  }

  const accounts = (accountsQuery.data ?? []).filter((account) => !account.archived)
  const members = membersQuery.data ?? []

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="transaction-form-heading" className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-7">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <p className="text-sm font-bold text-teal-800">{transaction ? 'Editar movimiento' : 'Nuevo movimiento'}</p>
            <h2 id="transaction-form-heading" className="text-2xl font-extrabold">{form.type === 'expense' ? 'Gasto' : 'Ingreso'}</h2>
          </div>
          <button type="button" className="rounded-xl px-3 py-2 text-slate-500 hover:bg-slate-100" onClick={onClose} aria-label="Cerrar formulario">✕</button>
        </div>
        {accountsQuery.isPending || membersQuery.isPending ? (
          <p role="status" className="py-8 text-center text-slate-600">Cargando opciones…</p>
        ) : accountsQuery.error || membersQuery.error ? (
          <ErrorMessage>{accountsQuery.error?.message ?? membersQuery.error?.message ?? 'No se pudieron cargar las opciones.'}</ErrorMessage>
        ) : accounts.length === 0 ? (
          <ErrorMessage>Primero agregá una cuenta para poder registrar movimientos.</ErrorMessage>
        ) : categories.length === 0 ? (
          <ErrorMessage>No hay categorías disponibles. Volvé a cargar la pantalla.</ErrorMessage>
        ) : (
          <form className="space-y-4" onSubmit={submit}>
            <label className="block text-sm font-semibold text-slate-700">
              Monto
              <input className={fieldClass + ' text-xl font-bold'} type="number" min="0.01" step="0.01" required autoFocus value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} placeholder="0" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-semibold text-slate-700">
                Tipo
                <select className={fieldClass} value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as TransactionType, categoryId: '' })}>
                  <option value="expense">Gasto</option>
                  <option value="income">Ingreso</option>
                </select>
              </label>
              <label className="block text-sm font-semibold text-slate-700">
                Fecha
                <input className={fieldClass} type="date" required value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />
              </label>
            </div>
            <label className="block text-sm font-semibold text-slate-700">
              Categoría
              <select className={fieldClass} required value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: event.target.value })}>
                <option value="">Elegí una categoría</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              Cuenta
              <select className={fieldClass} required value={form.accountId} onChange={(event) => setForm({ ...form, accountId: event.target.value })}>
                <option value="">Elegí una cuenta</option>
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
              </select>
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              Quién pagó
              <select className={fieldClass} required value={form.paidBy} onChange={(event) => setForm({ ...form, paidBy: event.target.value })}>
                {members.map((member) => <option key={member.uid} value={member.uid}>{member.name}</option>)}
              </select>
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              Nota
              <input className={fieldClass} maxLength={240} value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} placeholder="Opcional" />
            </label>
            <label className="flex min-h-12 items-center gap-3 rounded-xl bg-slate-50 px-4 text-base font-semibold">
              <input type="checkbox" className="h-5 w-5 accent-teal-700" checked={form.shared} onChange={(event) => setForm({ ...form, shared: event.target.checked })} />
              Gasto compartido
            </label>
            {mutation.error && <ErrorMessage>{mutation.error.message}</ErrorMessage>}
            <div className="flex gap-3 pt-1">
              <button type="button" className="secondary-button flex-1" onClick={onClose}>Cancelar</button>
              <button className="primary-button flex-1" disabled={mutation.isPending || accountsQuery.isPending}>
                {mutation.isPending ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}

export function TransactionsPage() {
  const { user } = useAuth()
  const householdId = user?.householdId ?? ''
  const transactionsQuery = useTransactions(householdId)
  const categoriesQuery = useCategories(householdId)
  const accountsQuery = useAccounts(householdId)
  const membersQuery = useHouseholdMembers(householdId)
  const deleteMutation = useDeleteTransaction(householdId)
  const categories = categoriesQuery.data ?? []
  const [search, setSearch] = useState('')
  const [month, setMonth] = useState(thisMonth())
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [personId, setPersonId] = useState('')
  const [type, setType] = useState<'all' | TransactionType>('all')
  const [receiptFilter, setReceiptFilter] = useState<'all' | 'with' | 'without'>('all')
  const [formState, setFormState] = useState<{ transaction: Transaction | null; type: TransactionType } | null>(null)

  const filtered = useMemo(() => {
    const categoryNames = new Map(categories.map((category) => [category.id, category.name.toLocaleLowerCase()]))
    const accountNames = new Map((accountsQuery.data ?? []).map((account) => [account.id, account.name.toLocaleLowerCase()]))
    return (transactionsQuery.data ?? []).filter((transaction) => {
      const text = `${transaction.note ?? ''} ${categoryNames.get(transaction.categoryId) ?? ''} ${accountNames.get(transaction.accountId) ?? ''}`.toLocaleLowerCase()
      if (search.trim() && !text.includes(search.trim().toLocaleLowerCase())) return false
      if (fromDate || toDate) {
        if (fromDate && transaction.date < fromDate) return false
        if (toDate && transaction.date > toDate) return false
      } else if (month && transaction.date.slice(0, 7) !== month) return false
      if (accountId && transaction.accountId !== accountId) return false
      if (categoryId && transaction.categoryId !== categoryId) return false
      if (personId && transaction.paidBy !== personId) return false
      if (type !== 'all' && transaction.type !== type) return false
      const hasReceipt = transaction.receipts.length > 0
      if (receiptFilter === 'with' && !hasReceipt) return false
      if (receiptFilter === 'without' && hasReceipt) return false
      return true
    })
  }, [transactionsQuery.data, categories, accountsQuery.data, search, fromDate, toDate, month, accountId, categoryId, personId, type, receiptFilter])

  function clearFilters() {
    setSearch('')
    setMonth(thisMonth())
    setFromDate('')
    setToDate('')
    setAccountId('')
    setCategoryId('')
    setPersonId('')
    setType('all')
    setReceiptFilter('all')
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-8 pt-6 sm:px-6 sm:pt-10">
      <div className="mb-6 flex items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-teal-800">Movimientos de tu hogar</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">Gastos e ingresos</h1>
        </div>
        <div className="flex gap-2">
          <button className="secondary-button !px-3" onClick={() => setFormState({ transaction: null, type: 'income' })}>+ Ingreso</button>
          <button className="primary-button !px-3" onClick={() => setFormState({ transaction: null, type: 'expense' })}>+ Gasto</button>
        </div>
      </div>

      <section className="mb-5 space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <label className="block text-sm font-semibold text-slate-700">
          Buscar
          <input className={fieldClass} type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nota, categoría o cuenta" />
        </label>
        <details>
          <summary className="cursor-pointer py-2 text-sm font-bold text-teal-800">Filtros</summary>
          <div className="grid grid-cols-2 gap-3 pt-2">
            <label className="text-sm font-semibold text-slate-700">Mes<input className={fieldClass} type="month" value={month} onChange={(event) => { setMonth(event.target.value); setFromDate(''); setToDate('') }} /></label>
            <label className="text-sm font-semibold text-slate-700">Tipo<select className={fieldClass} value={type} onChange={(event) => setType(event.target.value as typeof type)}><option value="all">Todos</option><option value="expense">Gastos</option><option value="income">Ingresos</option></select></label>
            <label className="text-sm font-semibold text-slate-700">Desde<input className={fieldClass} type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label>
            <label className="text-sm font-semibold text-slate-700">Hasta<input className={fieldClass} type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label>
            <label className="text-sm font-semibold text-slate-700">Cuenta<select className={fieldClass} value={accountId} onChange={(event) => setAccountId(event.target.value)}><option value="">Todas</option>{(accountsQuery.data ?? []).map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
            <label className="text-sm font-semibold text-slate-700">Categoría<select className={fieldClass} value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">Todas</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
            <label className="text-sm font-semibold text-slate-700">Quién pagó<select className={fieldClass} value={personId} onChange={(event) => setPersonId(event.target.value)}><option value="">Todos</option>{(membersQuery.data ?? []).map((member) => <option key={member.uid} value={member.uid}>{member.name}</option>)}</select></label>
            <label className="text-sm font-semibold text-slate-700">Comprobantes<select className={fieldClass} value={receiptFilter} onChange={(event) => setReceiptFilter(event.target.value as typeof receiptFilter)}><option value="all">Todos</option><option value="with">Con comprobante</option><option value="without">Sin comprobante</option></select></label>
          </div>
          <button className="mt-3 text-sm font-bold text-teal-800 underline" onClick={clearFilters}>Limpiar filtros</button>
        </details>
      </section>

      {transactionsQuery.isPending || categoriesQuery.isPending || accountsQuery.isPending ? (
        <div role="status" className="py-12 text-center font-semibold text-slate-600">Cargando movimientos…</div>
      ) : transactionsQuery.error || categoriesQuery.error || accountsQuery.error ? (
        <ErrorMessage>{transactionsQuery.error?.message ?? categoriesQuery.error?.message ?? accountsQuery.error?.message ?? 'No se pudieron cargar los datos.'}</ErrorMessage>
      ) : filtered.length === 0 ? (
        <section className="rounded-2xl border-2 border-dashed border-slate-300 px-5 py-12 text-center">
          <p className="text-lg font-bold text-slate-900">No hay movimientos para mostrar</p>
          <p className="mt-2 text-slate-600">Probá cambiar los filtros o registrá un gasto.</p>
        </section>
      ) : (
        <ul className="space-y-3">
          {filtered.map((transaction) => {
            const category = categories.find((item) => item.id === transaction.categoryId)
            const account = accountsQuery.data?.find((item) => item.id === transaction.accountId)
            const payer = membersQuery.data?.find((item) => item.uid === transaction.paidBy)
            return (
              <li key={transaction.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <span className="h-11 w-2 shrink-0 rounded-full" style={{ backgroundColor: category?.color ?? '#94a3b8' }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-slate-900">{transaction.note || category?.name || 'Movimiento'}</p>
                  <p className="mt-1 truncate text-sm text-slate-500">{transaction.date} · {category?.name ?? 'Categoría'} · {account?.name ?? 'Cuenta'}</p>
                  <p className="text-xs text-slate-500">{payer?.name ?? 'Miembro'}{transaction.shared ? ' · Compartido' : ''}{transaction.receipts.length ? ' · 📎' : ''}</p>
                </div>
                <div className="text-right">
                  <p className={`font-extrabold tabular-nums ${transaction.type === 'income' ? 'text-emerald-700' : 'text-slate-900'}`}>
                    {transaction.type === 'expense' ? '−' : '+'}{currency.format(transaction.amount)}
                  </p>
                  <div className="mt-1 flex justify-end gap-3 text-sm font-semibold">
                    <button className="text-teal-800 hover:underline" onClick={() => setFormState({ transaction, type: transaction.type })}>Editar</button>
                    <button
                      className="text-slate-500 hover:text-red-700"
                      disabled={deleteMutation.isPending}
                      onClick={() => {
                        if (window.confirm('¿Eliminar este movimiento?')) deleteMutation.mutate(transaction.id)
                      }}
                    >
                      Borrar
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {deleteMutation.error && <div className="mt-4"><ErrorMessage>{deleteMutation.error.message}</ErrorMessage></div>}
      {formState && (
        <TransactionForm
          transaction={formState.transaction}
          initialType={formState.type}
          categories={categories}
          householdId={householdId}
          onClose={() => setFormState(null)}
        />
      )}
    </main>
  )
}
