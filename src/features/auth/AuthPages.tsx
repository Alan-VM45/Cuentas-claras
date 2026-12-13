import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { authService, type RegistrationInput } from '../../services/authService'
import { useAuth } from './AuthProvider'

function readableError(error: Error): string {
  const code = (error as Error & { code?: string }).code
  if (code === 'auth/email-already-in-use') return 'Ya existe una cuenta con ese email.'
  if (code === 'auth/invalid-credential') return 'Email o contraseña incorrectos.'
  if (code === 'auth/weak-password') return 'La contraseña debe tener al menos 6 caracteres.'
  if (code === 'auth/invalid-email') return 'Ingresá un email válido.'
  return error.message || 'Ocurrió un error. Intentá nuevamente.'
}

function AuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8">
      <section className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl shadow-teal-900/5 sm:p-9">
        <div className="mb-7 text-center">
          <img className="mx-auto mb-3 h-16 w-16" src="/logo.svg" alt="" />
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Cuentas Claras</h1>
          <p className="mt-2 text-base text-slate-600">Las cuentas del hogar, en orden.</p>
        </div>
        {children}
      </section>
    </main>
  )
}

function FormError({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
      {message}
    </p>
  ) : null
}

const inputClass =
  'mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 text-base text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100'

export function LoginPage() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const mutation = useMutation({
    mutationFn: () => authService.signIn(email, password),
    onSuccess: () => navigate('/cuentas'),
  })

  if (loading) return <LoadingPage />
  if (user) return <Navigate to="/cuentas" replace />

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    mutation.mutate()
  }

  return (
    <AuthFrame>
      <form className="space-y-4" onSubmit={submit}>
        <label className="block text-sm font-semibold text-slate-700">
          Email
          <input className={inputClass} type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          Contraseña
          <input className={inputClass} type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <FormError message={mutation.error ? readableError(mutation.error) : null} />
        <button className="primary-button w-full" disabled={mutation.isPending}>
          {mutation.isPending ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
      <div className="mt-6 flex flex-col gap-3 text-center text-sm font-medium">
        <Link className="text-teal-800 hover:underline" to="/recuperar">Olvidé mi contraseña</Link>
        <p className="text-slate-600">¿Todavía no tenés cuenta? <Link className="text-teal-800 hover:underline" to="/registro">Crear cuenta</Link></p>
      </div>
    </AuthFrame>
  )
}

export function RegisterPage() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const [householdMode, setHouseholdMode] = useState<'create' | 'join'>('create')
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    householdName: '',
    inviteCode: '',
  })
  const mutation = useMutation({
    mutationFn: (input: RegistrationInput) => authService.register(input),
    onSuccess: () => navigate('/cuentas'),
  })

  if (loading) return <LoadingPage />
  if (user) return <Navigate to="/cuentas" replace />

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    mutation.mutate({
      ...form,
      householdName: householdMode === 'create' ? form.householdName : undefined,
      inviteCode: householdMode === 'join' ? form.inviteCode : undefined,
    })
  }

  return (
    <AuthFrame>
      <form className="space-y-4" onSubmit={submit}>
        <label className="block text-sm font-semibold text-slate-700">
          Tu nombre
          <input className={inputClass} autoComplete="name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          Email
          <input className={inputClass} type="email" autoComplete="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          Contraseña
          <input className={inputClass} type="password" autoComplete="new-password" minLength={6} required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
        </label>

        <fieldset className="space-y-3 rounded-2xl bg-slate-50 p-4">
          <legend className="px-1 text-sm font-bold text-slate-800">¿Cómo querés empezar?</legend>
          <label className="flex items-center gap-3 text-sm font-medium">
            <input type="radio" name="household-mode" checked={householdMode === 'create'} onChange={() => setHouseholdMode('create')} />
            Crear un hogar nuevo
          </label>
          <label className="flex items-center gap-3 text-sm font-medium">
            <input type="radio" name="household-mode" checked={householdMode === 'join'} onChange={() => setHouseholdMode('join')} />
            Unirme con un código
          </label>
          {householdMode === 'create' ? (
            <label className="block text-sm font-semibold text-slate-700">
              Nombre del hogar
              <input className={inputClass} placeholder="Por ejemplo, Casa" required value={form.householdName} onChange={(event) => setForm({ ...form, householdName: event.target.value })} />
            </label>
          ) : (
            <label className="block text-sm font-semibold text-slate-700">
              Código de invitación
              <input className={inputClass + ' uppercase tracking-widest'} minLength={8} maxLength={8} required value={form.inviteCode} onChange={(event) => setForm({ ...form, inviteCode: event.target.value.toUpperCase() })} />
            </label>
          )}
        </fieldset>
        <FormError message={mutation.error ? readableError(mutation.error) : null} />
        <button className="primary-button w-full" disabled={mutation.isPending}>
          {mutation.isPending ? 'Creando tu cuenta…' : 'Crear cuenta'}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-600">¿Ya tenés cuenta? <Link className="font-semibold text-teal-800 hover:underline" to="/login">Ingresar</Link></p>
    </AuthFrame>
  )
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const mutation = useMutation({
    mutationFn: () => authService.sendPasswordReset(email),
    onSuccess: () => setSent(true),
  })
  return (
    <AuthFrame>
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); mutation.mutate() }}>
        <p className="text-sm leading-6 text-slate-600">Te enviaremos un enlace para restablecer tu contraseña.</p>
        <label className="block text-sm font-semibold text-slate-700">
          Email
          <input className={inputClass} type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        {sent && <p role="status" className="text-sm font-semibold text-teal-800">Si existe una cuenta con ese email, vas a recibir el enlace.</p>}
        <FormError message={mutation.error ? readableError(mutation.error) : null} />
        <button className="primary-button w-full" disabled={mutation.isPending}>{mutation.isPending ? 'Enviando…' : 'Enviar enlace'}</button>
      </form>
      <p className="mt-5 text-center text-sm"><Link className="font-semibold text-teal-800 hover:underline" to="/login">Volver a ingresar</Link></p>
    </AuthFrame>
  )
}

export function LoadingPage() {
  return <main className="grid min-h-screen place-items-center text-base font-semibold text-teal-800">Cargando…</main>
}
