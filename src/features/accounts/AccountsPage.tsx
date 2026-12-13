import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Account, AccountType } from '../../types'
import { useAuth } from '../auth/AuthProvider'
import { useAccounts, useArchiveAccount, useSaveAccount } from './accountHooks'
import { useCreateInvite, useHousehold } from '../households/householdHooks'
import { useAppSecurity } from '../settings/AppSecurityProvider'
import { privateDisplay } from '../settings/privacyUtils'

const currency = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
})

const accountTypes: { value: AccountType; label: string }[] = [
  { value: 'cash', label: 'Efectivo' },
  { value: 'bank', label: 'Banco' },
  { value: 'card', label: 'Tarjeta' },
  { value: 'mercado_pago', label: 'Mercado Pago' },
]

const blankForm = { name: '', type: 'cash' as AccountType, initialBalance: '0' }

function ErrorNotice({ message }: { message: string }) {
  return <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{message}</p>
}

function AccountForm({
  account,
  onClose,
}: {
  account: Account | null
  onClose: () => void
}) {
  const { user } = useAuth()
  const { privacyHidden } = useAppSecurity()
  const [form, setForm] = useState(account
    ? {
        name: account.name,
        type: account.type,
        initialBalance: String(account.initialBalance),
        closingDay: String(account.closingDay ?? 20),
        dueDay: String(account.dueDay ?? 10),
      }
    : { ...blankForm, closingDay: '20', dueDay: '10' })
  const mutation = useSaveAccount(user?.householdId ?? '')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const initialBalance = Number(form.initialBalance)
    if (!Number.isFinite(initialBalance)) return
    mutation.mutate(
      {
        accountId: account?.id,
        input: {
          name: form.name.trim(),
          type: form.type,
          initialBalance,
          ...(form.type === 'card'
            ? { closingDay: Number(form.closingDay), dueDay: Number(form.dueDay) }
            : {}),
        },
      },
      { onSuccess: onClose },
    )
  }

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-slate-950/40 p-0 sm:items-center sm:p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="account-form-title" className="w-full max-w-lg rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 id="account-form-title" className="text-xl font-bold">{account ? 'Editar cuenta' : 'Nueva cuenta'}</h2>
          <button type="button" className="rounded-lg px-3 py-2 text-slate-500 hover:bg-slate-100" onClick={onClose} aria-label="Cerrar">✕</button>
        </div>
        <form className="space-y-4" onSubmit={submit}>
          <label className="block text-sm font-semibold text-slate-700">
            Nombre de la cuenta
            <input className="form-input" type={privacyHidden ? 'password' : 'text'} required maxLength={60} autoFocus value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Ej. Visa de Ana" />
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Tipo
            <select className="form-input" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as AccountType })}>
              {accountTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Saldo inicial
            <input className="form-input" type={privacyHidden ? 'password' : 'number'} inputMode="decimal" step="0.01" required value={form.initialBalance} onChange={(event) => setForm({ ...form, initialBalance: event.target.value })} />
          </label>
          {form.type === 'card' && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-semibold text-slate-700">
                Día de cierre
                <input className="form-input" type="number" min="1" max="31" required value={form.closingDay} onChange={(event) => setForm({ ...form, closingDay: event.target.value })} />
              </label>
              <label className="block text-sm font-semibold text-slate-700">
                Día de vencimiento
                <input className="form-input" type="number" min="1" max="31" required value={form.dueDay} onChange={(event) => setForm({ ...form, dueDay: event.target.value })} />
              </label>
            </div>
          )}
          {mutation.error && <ErrorNotice message={mutation.error.message} />}
          <div className="flex gap-3 pt-2">
            <button type="button" className="secondary-button flex-1" onClick={onClose}>Cancelar</button>
            <button className="primary-button flex-1" disabled={mutation.isPending}>{mutation.isPending ? 'Guardando…' : 'Guardar cuenta'}</button>
          </div>
        </form>
      </section>
    </div>
  )
}

function HouseholdInvite() {
  const { user } = useAuth()
  const householdId = user?.householdId ?? ''
  const householdQuery = useHousehold(householdId)
  const invite = useCreateInvite(householdId, user?.uid ?? '')
  const [code, setCode] = useState<string | null>(null)

  return (
    <section className="mb-7 rounded-2xl border border-teal-100 bg-teal-50 p-5 sm:flex sm:items-center sm:justify-between sm:gap-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-teal-800">Hogar compartido</p>
        <h2 className="mt-1 text-lg font-bold text-slate-900">
          {householdQuery.isPending ? 'Cargando hogar…' : householdQuery.data?.name ?? 'Tu hogar'}
        </h2>
        {householdQuery.error && <p role="alert" className="mt-2 text-sm text-red-800">{householdQuery.error.message}</p>}
        {code && <p className="mt-3 text-sm text-slate-700">Compartí este código con tu pareja: <strong className="ml-1 font-mono text-lg tracking-[0.2em]">{code}</strong></p>}
        {invite.error && <p role="alert" className="mt-2 text-sm text-red-800">{invite.error.message}</p>}
      </div>
      <button
        className="secondary-button mt-4 w-full sm:mt-0 sm:w-auto"
        disabled={invite.isPending}
        onClick={() => invite.mutate(undefined, { onSuccess: setCode })}
      >
        {invite.isPending ? 'Generando…' : code ? 'Generar otro código' : 'Invitar a alguien'}
      </button>
    </section>
  )
}

export function AccountsPage() {
  const { user } = useAuth()
  const { privacyHidden } = useAppSecurity()
  const householdId = user?.householdId ?? ''
  const accountsQuery = useAccounts(householdId)
  const archiveMutation = useArchiveAccount(householdId)
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<Account | null>(null)
  const [creating, setCreating] = useState(false)
  const activeAccounts = (accountsQuery.data ?? []).filter((account) => !account.archived)
  const total = activeAccounts.reduce((sum, account) => sum + account.currentBalance, 0)

  function archive(account: Account) {
    if (window.confirm(`¿Archivar "${privateDisplay(account.name, privacyHidden)}"?`)) {
      archiveMutation.mutate(account.id, {
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['accounts', householdId] }),
      })
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-7 sm:px-6 sm:py-10">
      <HouseholdInvite />
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-teal-800">Hola, {user?.name}</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">Tus cuentas</h1>
        </div>
        <button className="primary-button shrink-0" onClick={() => setCreating(true)}>+ Agregar</button>
      </div>

      <section className="mb-6 rounded-2xl bg-slate-900 p-5 text-white sm:p-6">
        <p className="text-sm font-medium text-slate-300">Saldo total disponible</p>
        <p className="mt-2 text-3xl font-extrabold tracking-tight">{privateDisplay(currency.format(total), privacyHidden)}</p>
      </section>

      {accountsQuery.isPending ? (
        <div role="status" className="py-12 text-center font-medium text-slate-600">Cargando tus cuentas…</div>
      ) : accountsQuery.error ? (
        <ErrorNotice message={`No se pudieron cargar las cuentas: ${accountsQuery.error.message}`} />
      ) : activeAccounts.length === 0 ? (
        <section className="rounded-2xl border-2 border-dashed border-slate-300 px-5 py-12 text-center">
          <p className="text-lg font-bold text-slate-900">Todavía no hay cuentas</p>
          <p className="mt-2 text-slate-600">Agregá efectivo, banco o una tarjeta para empezar.</p>
          <button className="primary-button mt-5" onClick={() => setCreating(true)}>Crear primera cuenta</button>
        </section>
      ) : (
        <ul className="space-y-3">
          {activeAccounts.map((account) => (
            <li key={account.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-teal-50 text-xl" aria-hidden="true">
                {account.type === 'cash' ? '💵' : account.type === 'bank' ? '🏦' : account.type === 'mercado_pago' ? '📲' : '💳'}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-slate-900">{privateDisplay(account.name, privacyHidden)}</p>
                <p className="mt-1 text-sm text-slate-500">{accountTypes.find((type) => type.value === account.type)?.label}</p>
              </div>
              <div className="text-right">
                <p className="font-bold tabular-nums text-slate-900">{privateDisplay(currency.format(account.currentBalance), privacyHidden)}</p>
                <div className="mt-1 flex justify-end gap-3 text-sm font-semibold">
                  <button className="text-teal-800 hover:underline" onClick={() => setEditing(account)}>Editar</button>
                  <button className="text-slate-500 hover:text-red-700" disabled={archiveMutation.isPending} onClick={() => archive(account)}>Archivar</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {archiveMutation.error && <div className="mt-4"><ErrorNotice message={`No se pudo archivar la cuenta: ${archiveMutation.error.message}`} /></div>}
      {creating && <AccountForm account={null} onClose={() => setCreating(false)} />}
      {editing && <AccountForm account={editing} onClose={() => setEditing(null)} />}
    </main>
  )
}
