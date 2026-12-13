import { useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { useHouseholdMembers } from '../households/householdHooks'
import { useTransactions } from '../transactions/transactionHooks'
import { currency } from '../dashboard/dashboardUtils'
import { useCreateSettlement, useSettlements } from './settlementHooks'
import { calculateDebtTransfers, type DebtTransfer } from './debtUtils'
import { useAppSecurity } from '../settings/AppSecurityProvider'
import { privateDisplay } from '../settings/privacyUtils'

function SettlementForm({
  transfer,
  householdId,
  onClose,
}: {
  transfer: DebtTransfer
  householdId: string
  onClose: () => void
}) {
  const { privacyHidden } = useAppSecurity()
  const create = useCreateSettlement(householdId)
  const [amount, setAmount] = useState(String(transfer.amount))
  const [note, setNote] = useState('')
  const membersQuery = useHouseholdMembers(householdId)
  const memberNames = new Map((membersQuery.data ?? []).map((member) => [member.uid, member.name]))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsedAmount = Number(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > transfer.amount) return
    create.mutate(
      {
        fromUid: transfer.fromUid,
        toUid: transfer.toUid,
        amount: parsedAmount,
        date: new Date().toISOString().slice(0, 10),
        note: note.trim(),
      },
      { onSuccess: onClose },
    )
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4">
      <form className="w-full max-w-md space-y-4 rounded-t-3xl bg-white p-5 sm:rounded-3xl sm:p-6" onSubmit={submit}>
        <h2 className="text-xl font-extrabold">Registrar pago</h2>
        <p className="text-sm text-slate-600">{memberNames.get(transfer.fromUid)} le paga a {memberNames.get(transfer.toUid)}.</p>
        <label className="block text-sm font-semibold text-slate-700">Monto<input className="form-input" type={privacyHidden ? 'password' : 'number'} inputMode="decimal" min="0.01" max={privacyHidden ? undefined : transfer.amount} step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
        <label className="block text-sm font-semibold text-slate-700">Nota<input className="form-input" maxLength={120} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Opcional" /></label>
        {create.error && <p role="alert" className="text-sm text-red-800">{create.error.message}</p>}
        <div className="flex gap-3"><button className="primary-button flex-1" disabled={create.isPending}>{create.isPending ? 'Guardando…' : 'Confirmar pago'}</button><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button></div>
      </form>
    </div>
  )
}

export function DebtsPage() {
  const { user } = useAuth()
  const { privacyHidden } = useAppSecurity()
  const householdId = user?.householdId ?? ''
  const transactions = useTransactions(householdId)
  const settlements = useSettlements(householdId)
  const members = useHouseholdMembers(householdId)
  const [selected, setSelected] = useState<DebtTransfer | null>(null)
  const transfers = useMemo(
    () => calculateDebtTransfers(transactions.data ?? [], settlements.data ?? [], members.data ?? []),
    [transactions.data, settlements.data, members.data],
  )
  const loading = transactions.isPending || settlements.isPending || members.isPending
  const error = transactions.error ?? settlements.error ?? members.error
  const names = new Map((members.data ?? []).map((member) => [member.uid, member.name]))

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-8 pt-6 sm:px-6 sm:pt-10">
      <p className="text-sm font-semibold text-teal-800">Gastos compartidos menos pagos registrados</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Deudas</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">Los gastos compartidos se dividen en partes iguales entre las personas del hogar.</p>
      {loading ? <p role="status" className="py-12 text-center font-semibold text-slate-600">Calculando saldos…</p> : error ? (
        <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error.message}</p>
      ) : transfers.length ? (
        <ul className="mt-5 space-y-3">
          {transfers.map((transfer) => (
            <li key={`${transfer.fromUid}-${transfer.toUid}`} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
              <div><p className="font-bold">{names.get(transfer.fromUid) ?? 'Miembro'} le debe a {names.get(transfer.toUid) ?? 'Miembro'}</p><p className="mt-1 text-xl font-extrabold tabular-nums">{privateDisplay(currency.format(transfer.amount), privacyHidden)}</p></div>
              <button className="primary-button" onClick={() => setSelected(transfer)}>Saldar</button>
            </li>
          ))}
        </ul>
      ) : <p className="mt-5 rounded-2xl border-2 border-dashed border-slate-300 p-10 text-center text-slate-600">No hay saldos pendientes entre los miembros.</p>}
      {selected && <SettlementForm transfer={selected} householdId={householdId} onClose={() => setSelected(null)} />}
    </main>
  )
}
