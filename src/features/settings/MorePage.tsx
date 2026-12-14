import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { authService } from '../../services/authService'
import { useAuth } from '../auth/AuthProvider'
import { useCreateInvite, useHousehold, useHouseholdMembers } from '../households/householdHooks'
import { useInstallPrompt } from '../pwa/useInstallPrompt'
import { useTheme, type ThemePreference } from './ThemeProvider'
import { useCategories, useCreateCategory, useEditCategory } from '../transactions/transactionHooks'
import { useAppMode } from './AppModeProvider'
import { useAppSecurity } from './AppSecurityProvider'
import type { Category } from '../../types'
import { NotificationSettings } from '../notifications/NotificationSettings'

const sections = [
  { title: 'Presupuestos', description: 'Límites mensuales por categoría', href: '/presupuestos', icon: '🎯' },
  { title: 'Metas de ahorro', description: 'Ahorren para lo que importa', href: '/metas', icon: '🐷' },
  { title: 'Tarjetas y cuotas', description: 'Cierres, vencimientos y planes', href: '/tarjetas', icon: '💳' },
  { title: 'Deudas', description: 'Saldos entre miembros del hogar', href: '/deudas', icon: '🤝' },
  { title: 'Recordatorios', description: 'Vencimientos y calendario', href: '/recordatorios', icon: '🔔' },
  { title: 'Gastos recurrentes', description: 'Servicios y pagos fijos', href: '/recurrentes', icon: '🔁' },
  { title: 'Proyección', description: 'Estimación a 3, 6 y 12 meses', href: '/proyeccion', icon: '📈' },
  { title: 'Exportar e importar', description: 'Excel, CSV y PDF', href: '/exportar-importar', icon: '📄' },
]

function CategoryManager({ householdId }: { householdId: string }) {
  const categoriesQuery = useCategories(householdId)
  const edit = useEditCategory(householdId)
  const create = useCreateCategory(householdId)
  const [editing, setEditing] = useState<Category | null>(null)
  const [name, setName] = useState('')
  const [color, setColor] = useState('#14b8a6')

  function startEdit(category: Category) {
    setEditing(category)
    setName(category.name)
    setColor(category.color)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = { name: name.trim(), color }
    if (!input.name) return
    const reset = () => {
      setEditing(null)
      setName('')
    }
    if (editing) edit.mutate({ categoryId: editing.id, input }, { onSuccess: reset })
    else create.mutate(input, { onSuccess: reset })
  }

  return (
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-xl font-extrabold">Categorías</h2>
      <p className="mt-1 text-sm text-slate-600">Editá las categorías disponibles en tus movimientos.</p>
      {categoriesQuery.isPending ? (
        <p role="status" className="mt-4 text-slate-600">Cargando categorías…</p>
      ) : categoriesQuery.error ? (
        <p role="alert" className="mt-4 text-sm text-red-800">{categoriesQuery.error.message}</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {(categoriesQuery.data ?? []).map((category) => (
            <li key={category.id} className="flex items-center justify-between gap-3 py-3">
              <span className="flex items-center gap-3 font-semibold"><i className="h-4 w-4 rounded-full" style={{ backgroundColor: category.color }} />{category.name}</span>
              <button className="text-sm font-bold text-teal-800" onClick={() => startEdit(category)}>Editar</button>
            </li>
          ))}
        </ul>
      )}
      <form className="mt-4 grid grid-cols-[1fr_auto] gap-2" onSubmit={submit}>
        <input className="form-input" required maxLength={40} value={name} onChange={(event) => setName(event.target.value)} placeholder={editing ? 'Nombre de categoría' : 'Nueva categoría'} aria-label="Nombre de categoría" />
        <input className="h-12 w-14 cursor-pointer rounded-lg border border-slate-300 p-1" type="color" value={color} onChange={(event) => setColor(event.target.value)} aria-label="Color de categoría" />
        <div className="col-span-2 flex gap-2">
          <button className="primary-button flex-1" disabled={edit.isPending || create.isPending}>{edit.isPending || create.isPending ? 'Guardando…' : editing ? 'Guardar cambios' : 'Agregar categoría'}</button>
          {editing && <button type="button" className="secondary-button" onClick={() => { setEditing(null); setName('') }}>Cancelar</button>}
        </div>
      </form>
      {(edit.error || create.error) && <p role="alert" className="mt-3 text-sm text-red-800">{edit.error?.message ?? create.error?.message}</p>}
    </section>
  )
}

export function MorePage() {
  const { user } = useAuth()
  const { demoMode, setDemoMode } = useAppMode()
  const security = useAppSecurity()
  const householdId = user?.householdId ?? ''
  const householdQuery = useHousehold(householdId)
  const membersQuery = useHouseholdMembers(householdId)
  const invite = useCreateInvite(householdId, user?.uid ?? '')
  const { theme, setTheme } = useTheme()
  const install = useInstallPrompt()
  const navigate = useNavigate()
  const [inviteCode, setInviteCode] = useState('')
  const signOut = useMutation({
    mutationFn: authService.signOut,
    onSuccess: () => navigate('/login'),
  })

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-8 pt-6 sm:px-6 sm:pt-10">
      <p className="text-sm font-semibold text-teal-800">Tu hogar, a tu manera</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">Más opciones</h1>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {sections.map((section) => (
          <Link key={section.href} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-teal-300" to={section.href}>
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-teal-50 text-2xl">{section.icon}</span>
            <span><strong className="block text-base">{section.title}</strong><small className="mt-1 block text-sm text-slate-600">{section.description}</small></span>
            <span className="ml-auto text-xl text-slate-400" aria-hidden="true">›</span>
          </Link>
        ))}
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-xl font-extrabold">Instalar app</h2>
        {!install.installed && install.isIOS ? (
          <p className="mt-2 text-sm leading-6 text-slate-600">En Safari, tocá <strong>Compartir</strong> y elegí <strong>Agregar a pantalla de inicio</strong>.</p>
        ) : !install.installed && install.canPrompt ? (
          <button className="primary-button mt-3 w-full sm:w-auto" onClick={() => void install.install()}>Instalar app</button>
        ) : install.installed ? (
          <p className="mt-2 text-sm font-medium text-teal-800">La app ya está instalada en este dispositivo.</p>
        ) : (
          <p className="mt-2 text-sm text-slate-600">Cuando el navegador permita instalarla, vas a ver el botón acá.</p>
        )}
      </section>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-xl font-extrabold">Ajustes</h2>
        <label className="mt-4 block text-sm font-semibold text-slate-700">
          Apariencia
          <select className="form-input" value={theme} onChange={(event) => setTheme(event.target.value as ThemePreference)}>
            <option value="system">Según el sistema</option><option value="light">Claro</option><option value="dark">Oscuro</option>
          </select>
        </label>
        <section className="mt-5 border-t border-slate-200 pt-5">
          <h3 className="text-lg font-bold">Bloqueo con PIN</h3>
          <p className="mt-1 text-sm leading-6 text-slate-600">PIN de 4 dígitos protegido con un hash local. Se solicita al abrir la app y tras un minuto en segundo plano.</p>
          {security.pinConfigured ? (
            <button type="button" className="secondary-button mt-3 w-full sm:w-auto" onClick={() => {
              if (window.confirm('¿Desactivar el PIN de este dispositivo?')) security.removePin()
            }}>Desactivar PIN</button>
          ) : <PinSetup />}
        </section>
        {user && <NotificationSettings uid={user.uid} />}
      </section>

      <section className={`mt-6 rounded-2xl border p-5 ${demoMode ? 'border-amber-400 bg-amber-100' : 'border-slate-200 bg-white'}`}>
        <div className="flex items-start gap-4">
          <span className="min-w-0 flex-1">
            <h2 className="text-xl font-extrabold">Modo demo</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">Explorá cuentas, movimientos, tarjetas, metas y gráficos con datos ficticios, en solo lectura. No se consultará ni modificará Firestore.</p>
          </span>
          <label className="flex shrink-0 items-center gap-2 font-semibold">
            <span className="sr-only">Activar modo demo</span>
            <input className="h-6 w-6 accent-teal-700" type="checkbox" checked={demoMode} onChange={(event) => setDemoMode(event.target.checked)} />
            {demoMode ? 'Activo' : 'Probar'}
          </label>
        </div>
        {demoMode && <button className="primary-button mt-4 w-full" onClick={() => setDemoMode(false)}>Salir del modo demo</button>}
      </section>

      <section className="mt-6 rounded-2xl border border-teal-100 bg-teal-50 p-5">
        <h2 className="text-xl font-extrabold">Hogar e invitación</h2>
        {householdQuery.isPending ? <p role="status" className="mt-2 text-slate-600">Cargando hogar…</p> : householdQuery.error ? (
          <p role="alert" className="mt-2 text-sm text-red-800">{householdQuery.error.message}</p>
        ) : <p className="mt-2 font-semibold">{householdQuery.data?.name}</p>}
        <div className="mt-5 border-t border-teal-100 pt-4">
          <h3 className="text-lg font-bold">Integrantes del hogar</h3>
          {membersQuery.isPending ? (
            <p role="status" className="mt-2 text-sm text-slate-600">Cargando integrantes…</p>
          ) : membersQuery.error ? (
            <p role="alert" className="mt-2 text-sm text-red-800">{membersQuery.error.message}</p>
          ) : membersQuery.data?.length ? (
            <ul className="mt-2 divide-y divide-slate-200">
              {[...membersQuery.data]
                .sort((left, right) => left.role === right.role ? left.name.localeCompare(right.name) : left.role === 'owner' ? -1 : 1)
                .map((member) => (
                  <li key={member.uid} className="flex items-center justify-between gap-3 py-3">
                    <span className="min-w-0 truncate font-semibold">{member.name}{member.uid === user?.uid ? ' (vos)' : ''}</span>
                    <span className="shrink-0 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-900">
                      {member.role === 'owner' ? 'Propietario/a' : 'Integrante'}
                    </span>
                  </li>
                ))}
            </ul>
          ) : <p className="mt-2 text-sm text-slate-600">No se encontraron integrantes para este hogar.</p>}
        </div>
        {inviteCode && <p role="status" className="mt-3 text-sm">Código para compartir: <strong className="font-mono text-lg tracking-widest">{inviteCode}</strong></p>}
        {invite.error && <p role="alert" className="mt-2 text-sm text-red-800">{invite.error.message}</p>}
        <button className="secondary-button mt-4 w-full sm:w-auto" disabled={invite.isPending} onClick={() => invite.mutate(undefined, { onSuccess: setInviteCode })}>
          {invite.isPending ? 'Generando código…' : 'Generar invitación'}
        </button>
      </section>

      <CategoryManager householdId={householdId} />

      {signOut.error && <p role="alert" className="mt-4 text-sm text-red-800">{signOut.error.message}</p>}
      {demoMode ? (
        <button className="secondary-button mt-6 w-full text-red-700 sm:w-auto" onClick={() => setDemoMode(false)}>Salir del modo demo</button>
      ) : (
        <button className="secondary-button mt-6 w-full text-red-700 sm:w-auto" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
          {signOut.isPending ? 'Cerrando sesión…' : 'Cerrar sesión'}
        </button>
      )}
    </main>
  )
}

function PinSetup() {
  const { setPin } = useAppSecurity()
  const [pin, setPinValue] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (!/^\d{4}$/.test(pin)) {
      setError('El PIN debe tener exactamente 4 dígitos.')
      return
    }
    if (pin !== confirmation) {
      setError('Los PIN no coinciden.')
      return
    }
    setSaving(true)
    try {
      await setPin(pin)
      setPinValue('')
      setConfirmation('')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo guardar el PIN.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="mt-3 space-y-3" onSubmit={(event) => void submit(event)}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold text-slate-700">PIN nuevo
          <input className="form-input" type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{4}" maxLength={4} required value={pin} onChange={(event) => setPinValue(event.target.value.replace(/\D/g, '').slice(0, 4))} />
        </label>
        <label className="text-sm font-semibold text-slate-700">Repetir PIN
          <input className="form-input" type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{4}" maxLength={4} required value={confirmation} onChange={(event) => setConfirmation(event.target.value.replace(/\D/g, '').slice(0, 4))} />
        </label>
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <button className="secondary-button w-full sm:w-auto" disabled={saving || pin.length !== 4 || confirmation.length !== 4}>{saving ? 'Protegiendo PIN…' : 'Activar PIN'}</button>
    </form>
  )
}

export function FeaturePlaceholder({ title }: { title: string }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link to="/mas" className="text-sm font-bold text-teal-800">‹ Más opciones</Link>
      <h1 className="mt-3 text-3xl font-extrabold">{title}</h1>
      <p className="mt-3 text-slate-600">Esta sección se habilita en las próximas etapas.</p>
    </main>
  )
}
