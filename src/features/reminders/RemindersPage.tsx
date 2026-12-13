import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { currency } from '../dashboard/dashboardUtils'
import type { ReminderType } from '../../types'
import { reminderService } from '../../services/reminderService'
import { useCreateReminder, useDeleteReminder, useReminders, useUpdateReminder } from './reminderHooks'
import { useAppSecurity } from '../settings/AppSecurityProvider'
import { privateDisplay } from '../settings/privacyUtils'

function localDate(): string {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function RemindersPage() {
  const { user } = useAuth()
  const { privacyHidden } = useAppSecurity()
  const householdId = user?.householdId ?? ''
  const reminders = useReminders(householdId)
  const create = useCreateReminder(householdId)
  const update = useUpdateReminder(householdId)
  const remove = useDeleteReminder(householdId)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(localDate())
  const [amount, setAmount] = useState('')
  const [type, setType] = useState<ReminderType>('bill')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsedAmount = amount === '' ? undefined : Number(amount)
    if (!title.trim() || (parsedAmount !== undefined && (!Number.isFinite(parsedAmount) || parsedAmount <= 0))) return
    create.mutate(
      { title: title.trim(), date, type, done: false, ...(parsedAmount !== undefined ? { amount: parsedAmount } : {}) },
      { onSuccess: () => { setTitle(''); setAmount('') } },
    )
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-8 pt-6 sm:px-6 sm:pt-10">
      <p className="text-sm font-semibold text-teal-800">Vencimientos sin sorpresas</p>
      <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight">Recordatorios</h1>
        <button className="secondary-button" disabled={!reminders.data?.some((item) => !item.done)} onClick={() => reminders.data && reminderService.downloadCalendar(reminders.data)}>Descargar .ics</button>
      </div>
      <form className="mt-5 space-y-3 rounded-2xl border border-slate-200 bg-white p-5" onSubmit={submit}>
        <h2 className="text-xl font-extrabold">Agregar recordatorio</h2>
        <label className="block text-sm font-semibold text-slate-700">Título<input className="form-input" required maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ej. Pagar internet" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm font-semibold text-slate-700">Fecha<input className="form-input" type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <label className="text-sm font-semibold text-slate-700">Tipo<select className="form-input" value={type} onChange={(event) => setType(event.target.value as ReminderType)}><option value="bill">Servicio / factura</option><option value="card_due">Vencimiento de tarjeta</option><option value="other">Otro</option></select></label>
        </div>
        <label className="block text-sm font-semibold text-slate-700">Monto (opcional)<input className="form-input" type={privacyHidden ? 'password' : 'number'} inputMode="decimal" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
        {create.error && <p role="alert" className="text-sm text-red-800">{create.error.message}</p>}
        <button className="primary-button w-full" disabled={create.isPending}>{create.isPending ? 'Guardando…' : 'Guardar recordatorio'}</button>
      </form>

      {reminders.isPending ? <p role="status" className="py-12 text-center font-semibold text-slate-600">Cargando recordatorios…</p> : reminders.error ? (
        <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{reminders.error.message}</p>
      ) : reminders.data?.length ? (
        <ul className="mt-5 space-y-3">
          {reminders.data.map((reminder) => (
            <li key={reminder.id} className={`flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 ${reminder.done ? 'opacity-60' : ''}`}>
              <input className="h-5 w-5 accent-teal-700" type="checkbox" checked={reminder.done} aria-label={`Marcar ${reminder.title} como ${reminder.done ? 'pendiente' : 'hecho'}`} onChange={(event) => update.mutate({ id: reminder.id, done: event.target.checked })} />
              <div className="min-w-0 flex-1">
                <p className={`truncate font-bold ${reminder.done ? 'line-through' : ''}`}>{reminder.title}</p>
                <p className="mt-1 text-sm text-slate-600">{reminder.date} · {reminder.type === 'card_due' ? 'Tarjeta' : reminder.type === 'bill' ? 'Servicio' : 'Otro'}{reminder.amount !== undefined ? ` · ${privateDisplay(currency.format(reminder.amount), privacyHidden)}` : ''}</p>
              </div>
              <button className="px-2 py-2 text-sm font-semibold text-red-700" disabled={remove.isPending} onClick={() => {
                if (window.confirm(`¿Eliminar "${reminder.title}"?`)) remove.mutate(reminder.id)
              }}>Eliminar</button>
            </li>
          ))}
        </ul>
      ) : <p className="mt-5 rounded-2xl border-2 border-dashed border-slate-300 p-10 text-center text-slate-600">No hay recordatorios cargados.</p>}
      {(update.error || remove.error) && <p role="alert" className="mt-4 text-sm text-red-800">{update.error?.message ?? remove.error?.message}</p>}
    </main>
  )
}
