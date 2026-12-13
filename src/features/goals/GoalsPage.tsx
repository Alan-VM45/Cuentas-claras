import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { useHouseholdMembers } from '../households/householdHooks'
import type { Goal } from '../../types'
import { currency } from '../dashboard/dashboardUtils'
import { useAppSecurity } from '../settings/AppSecurityProvider'
import { privateDisplay } from '../settings/privacyUtils'
import { useContributeToGoal, useDeleteGoal, useGoalContributions, useGoals, useSaveGoal } from './goalHooks'

function GoalCard({ goal, householdId, uid }: { goal: Goal; householdId: string; uid: string }) {
  const { privacyHidden } = useAppSecurity()
  const contributions = useGoalContributions(householdId, goal.id)
  const members = useHouseholdMembers(householdId)
  const contribute = useContributeToGoal(householdId, goal.id)
  const remove = useDeleteGoal(householdId)
  const [amount, setAmount] = useState('')
  const percent = goal.targetAmount > 0 ? (goal.savedAmount / goal.targetAmount) * 100 : 0
  const memberNames = new Map((members.data ?? []).map((member) => [member.uid, member.name]))

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold">{goal.name}</h2>
          {goal.deadline && <p className="mt-1 text-sm text-slate-600">Fecha objetivo: {goal.deadline}</p>}
        </div>
        <button className="text-sm font-semibold text-red-700" disabled={remove.isPending} onClick={() => {
          if (window.confirm(`¿Eliminar la meta "${goal.name}"?`)) remove.mutate(goal.id)
        }}>Eliminar</button>
      </div>
      <div className="mt-4 flex items-baseline justify-between gap-2">
        <strong className="text-lg tabular-nums">{privateDisplay(currency.format(goal.savedAmount), privacyHidden)}</strong>
        <span className="text-sm text-slate-600">de {privateDisplay(currency.format(goal.targetAmount), privacyHidden)}</span>
      </div>
      <div className="mt-2 h-3 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={`Progreso de ${goal.name}`} aria-valuenow={privacyHidden ? 0 : Math.min(percent, 100)} aria-valuemin={0} aria-valuemax={100}>
        {!privacyHidden && <div className="h-full rounded-full bg-teal-600" style={{ width: `${Math.min(percent, 100)}%` }} />}
      </div>
      <p className="mt-2 text-sm font-semibold text-teal-800">{privacyHidden ? '••••' : `${Math.round(percent)}% ahorrado`}</p>

      <form className="mt-4 flex gap-2" onSubmit={(event) => {
        event.preventDefault()
        const parsedAmount = Number(amount)
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return
        contribute.mutate({ amount: parsedAmount, date: new Date().toISOString().slice(0, 10), contributedBy: uid }, { onSuccess: () => setAmount('') })
      }}>
        <label className="sr-only" htmlFor={`contribution-${goal.id}`}>Nuevo aporte para {goal.name}</label>
        <input id={`contribution-${goal.id}`} className="form-input !mt-0 min-w-0 flex-1" type={privacyHidden ? 'password' : 'number'} inputMode="decimal" min="0.01" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Monto del aporte" />
        <button className="primary-button" disabled={contribute.isPending}>{contribute.isPending ? 'Guardando…' : 'Aportar'}</button>
      </form>
      {contribute.error && <p role="alert" className="mt-2 text-sm text-red-800">{contribute.error.message}</p>}
      {remove.error && <p role="alert" className="mt-2 text-sm text-red-800">{remove.error.message}</p>}
      <details className="mt-4">
        <summary className="cursor-pointer text-sm font-bold text-teal-800">Ver aportes</summary>
        {contributions.isPending ? <p className="mt-2 text-sm text-slate-600">Cargando aportes…</p> : contributions.error ? (
          <p role="alert" className="mt-2 text-sm text-red-800">{contributions.error.message}</p>
        ) : contributions.data?.length ? (
          <ul className="mt-2 divide-y divide-slate-100">
            {contributions.data.map((item) => <li key={item.id} className="flex justify-between gap-3 py-2 text-sm"><span>{item.date} · {memberNames.get(item.contributedBy) ?? 'Miembro'}</span><strong>{privateDisplay(currency.format(item.amount), privacyHidden)}</strong></li>)}
          </ul>
        ) : <p className="mt-2 text-sm text-slate-600">Todavía no hay aportes.</p>}
      </details>
    </section>
  )
}

export function GoalsPage() {
  const { user } = useAuth()
  const { privacyHidden } = useAppSecurity()
  const householdId = user?.householdId ?? ''
  const goalsQuery = useGoals(householdId)
  const save = useSaveGoal(householdId)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [targetAmount, setTargetAmount] = useState('')
  const [deadline, setDeadline] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const target = Number(targetAmount)
    if (!name.trim() || !Number.isFinite(target) || target <= 0) return
    save.mutate(
      { input: { name: name.trim(), targetAmount: target, savedAmount: 0, ...(deadline ? { deadline } : {}) } },
      { onSuccess: () => { setOpen(false); setName(''); setTargetAmount(''); setDeadline('') } },
    )
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-8 pt-6 sm:px-6 sm:pt-10">
      <p className="text-sm font-semibold text-teal-800">Un objetivo a la vez</p>
      <div className="mt-1 flex items-end justify-between gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight">Metas de ahorro</h1>
        <button className="primary-button shrink-0" onClick={() => setOpen(true)}>+ Nueva meta</button>
      </div>
      {open && (
        <form className="mt-5 space-y-4 rounded-2xl border border-slate-200 bg-white p-5" onSubmit={submit}>
          <h2 className="text-xl font-bold">Crear una meta</h2>
          <label className="block text-sm font-semibold text-slate-700">Nombre<input className="form-input" required maxLength={70} value={name} onChange={(event) => setName(event.target.value)} placeholder="Ej. Vacaciones" /></label>
          <label className="block text-sm font-semibold text-slate-700">Monto objetivo<input className="form-input" type={privacyHidden ? 'password' : 'number'} inputMode="decimal" min="0.01" step="0.01" required value={targetAmount} onChange={(event) => setTargetAmount(event.target.value)} /></label>
          <label className="block text-sm font-semibold text-slate-700">Fecha objetivo (opcional)<input className="form-input" type="date" value={deadline} onChange={(event) => setDeadline(event.target.value)} /></label>
          {save.error && <p role="alert" className="text-sm text-red-800">{save.error.message}</p>}
          <div className="flex gap-3"><button className="primary-button flex-1" disabled={save.isPending}>{save.isPending ? 'Guardando…' : 'Crear meta'}</button><button type="button" className="secondary-button" onClick={() => setOpen(false)}>Cancelar</button></div>
        </form>
      )}
      {goalsQuery.isPending ? <p role="status" className="py-12 text-center font-semibold text-slate-600">Cargando metas…</p> : goalsQuery.error ? (
        <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{goalsQuery.error.message}</p>
      ) : goalsQuery.data?.length ? (
        <div className="mt-5 space-y-4">{goalsQuery.data.map((goal) => <GoalCard key={goal.id} goal={goal} householdId={householdId} uid={user?.uid ?? ''} />)}</div>
      ) : <p className="mt-5 rounded-2xl border-2 border-dashed border-slate-300 p-10 text-center text-slate-600">Todavía no hay metas. Creá una para empezar a ahorrar juntos.</p>}
    </main>
  )
}
