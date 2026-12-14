import { Suspense, lazy, useState, type FormEvent } from 'react'
import { QueryClient, QueryClientProvider, useMutation } from '@tanstack/react-query'
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import { AuthProvider, useAuth } from '../features/auth/AuthProvider'
import { ForgotPasswordPage, LoadingPage, LoginPage, RegisterPage } from '../features/auth/AuthPages'
import { AccountsPage } from '../features/accounts/AccountsPage'
import { TransactionsPage } from '../features/transactions/TransactionsPage'
import { MorePage } from '../features/settings/MorePage'
import { ThemeProvider } from '../features/settings/ThemeProvider'
import { authService } from '../services/authService'
import { DashboardPage } from '../features/dashboard/DashboardPages'
import { BudgetsPage } from '../features/budgets/BudgetsPage'
import { GoalsPage } from '../features/goals/GoalsPage'
import { CardsPage } from '../features/cards/CardsPage'
import { DebtsPage } from '../features/debts/DebtsPage'
import { RemindersPage } from '../features/reminders/RemindersPage'
import { RecurringPage } from '../features/recurring/RecurringPage'
import { AppModeProvider, useAppMode } from '../features/settings/AppModeProvider'
import { AppSecurityProvider, useAppSecurity } from '../features/settings/AppSecurityProvider'
import { useNotificationBridge } from '../features/notifications/notificationHooks'

const ChartsPage = lazy(() => import('../features/dashboard/ChartsPage').then((module) => ({ default: module.ChartsPage })))
const ProjectionPage = lazy(() => import('../features/projection/ProjectionPage').then((module) => ({ default: module.ProjectionPage })))
const ImportExportPage = lazy(() => import('../features/importExport/ImportExportPage').then((module) => ({ default: module.ImportExportPage })))

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
})

const tabs = [
  { to: '/inicio', label: 'Inicio', icon: '⌂' },
  { to: '/gastos', label: 'Gastos', icon: '＋' },
  { to: '/cuentas', label: 'Cuentas', icon: '▤' },
  { to: '/graficos', label: 'Gráficos', icon: '▥' },
  { to: '/mas', label: 'Más', icon: '•••' },
]

function BottomNavigation() {
  return (
    <nav aria-label="Navegación principal" className="bottom-navigation fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto grid max-w-3xl grid-cols-5">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) => `flex min-h-[64px] flex-col items-center justify-center gap-1 px-1 text-xs font-semibold ${isActive ? 'text-teal-800' : 'text-slate-500'}`}
          >
            <span className="text-xl leading-none" aria-hidden="true">{tab.icon}</span>
            <span>{tab.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

function PinUnlockGate() {
  const { unlockPin, forgetPin } = useAppSecurity()
  const { demoMode, setDemoMode } = useAppMode()
  const navigate = useNavigate()
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (!await unlockPin(pin)) setError('El PIN no es correcto.')
      else setPin('')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo verificar el PIN.')
    } finally {
      setBusy(false)
    }
  }

  async function forgotPin() {
    setBusy(true)
    setError(null)
    try {
      await authService.signOut()
      forgetPin()
      if (demoMode) setDemoMode(false)
      navigate('/login', { replace: true })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo cerrar la sesión.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-4 py-8">
      <section className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl">
        <h1 className="text-2xl font-extrabold">App bloqueada</h1>
        <p className="mt-2 text-sm text-slate-600">Ingresá tu PIN de 4 dígitos para continuar.</p>
        <form className="mt-5 space-y-4" onSubmit={(event) => void submit(event)}>
          <label className="block text-sm font-semibold text-slate-700">
            PIN
            <input className="form-input text-center text-2xl tracking-[0.5em]" type="password" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{4}" maxLength={4} required autoFocus value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 4))} />
          </label>
          {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          <button className="primary-button w-full" disabled={busy || pin.length !== 4}>{busy ? 'Verificando…' : 'Desbloquear'}</button>
        </form>
        <button className="mt-4 w-full text-sm font-semibold text-teal-800 underline" disabled={busy} onClick={() => void forgotPin()}>
          Olvidé mi PIN
        </button>
      </section>
    </main>
  )
}

function ProtectedLayout() {
  const { user, loading, error } = useAuth()
  const { demoMode, setDemoMode } = useAppMode()
  const { privacyHidden, togglePrivacy, pinLocked } = useAppSecurity()
  const navigate = useNavigate()
  const signOutMutation = useMutation({
    mutationFn: authService.signOut,
    onSuccess: () => navigate('/login'),
  })
  useNotificationBridge(demoMode ? undefined : user?.uid)
  if (loading) return <LoadingPage />
  if (error) {
    return (
      <main className="grid min-h-screen place-items-center p-6">
        <div className="max-w-md rounded-2xl bg-white p-6 text-center shadow">
          <p role="alert" className="font-semibold text-red-800">{error}</p>
          {signOutMutation.error && <p role="alert" className="mt-3 text-sm text-red-800">{signOutMutation.error.message}</p>}
          <button className="primary-button mt-4" disabled={signOutMutation.isPending} onClick={() => signOutMutation.mutate()}>Cerrar sesión</button>
        </div>
      </main>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  if (pinLocked) return <PinUnlockGate />
  return (
    <div className="min-h-screen bg-slate-50 pb-[calc(72px+env(safe-area-inset-bottom))]">
      {demoMode && (
        <aside role="status" className="flex items-center justify-center gap-3 bg-amber-300 px-4 py-2 text-sm font-extrabold text-amber-950">
          <span>Modo demo · datos ficticios de solo lectura</span>
          <button className="rounded-lg bg-amber-950 px-3 py-1 text-white" onClick={() => setDemoMode(false)}>Salir del demo</button>
        </aside>
      )}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3 sm:px-6">
          <Link className="flex items-center gap-2 font-extrabold text-slate-900" to="/inicio">
            <img className="h-9 w-9" src="/logo.svg" alt="" />
            <span>Cuentas Claras</span>
          </Link>
          <div className="flex max-w-[55%] items-center gap-3">
            <span className="truncate text-sm font-medium text-slate-600">{user.name}</span>
            <button type="button" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-700 hover:bg-slate-100" aria-label={privacyHidden ? 'Mostrar montos y datos privados' : 'Ocultar montos y datos privados'} aria-pressed={privacyHidden} onClick={togglePrivacy}>
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                {privacyHidden ? <><path d="M3 3l18 18" /><path d="M10.6 10.6a2 2 0 002.8 2.8" /><path d="M9.9 5.2A10.7 10.7 0 0112 5c5 0 9 4.5 10 7a12.3 12.3 0 01-3 4.2" /><path d="M6.2 6.2C3.9 7.7 2.5 10 2 12c.5 1.4 1.8 3.3 4 4.8A10.8 10.8 0 0012 19c1.2 0 2.3-.2 3.3-.6" /></> : <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>}
              </svg>
            </button>
          </div>
        </div>
      </header>
      <Routes>
        <Route path="/inicio" element={<DashboardPage />} />
        <Route path="/gastos" element={<TransactionsPage />} />
        <Route path="/cuentas" element={<AccountsPage />} />
        <Route path="/graficos" element={<Suspense fallback={<div role="status" className="p-8 text-center">Cargando gráficos…</div>}><ChartsPage /></Suspense>} />
        <Route path="/mas" element={<MorePage />} />
        <Route path="/presupuestos" element={<BudgetsPage />} />
        <Route path="/metas" element={<GoalsPage />} />
        <Route path="/tarjetas" element={<CardsPage />} />
        <Route path="/deudas" element={<DebtsPage />} />
        <Route path="/recordatorios" element={<RemindersPage />} />
        <Route path="/recurrentes" element={<RecurringPage />} />
        <Route path="/proyeccion" element={<Suspense fallback={<div role="status" className="p-8 text-center">Calculando proyección…</div>}><ProjectionPage /></Suspense>} />
        <Route path="/exportar-importar" element={<Suspense fallback={<div role="status" className="p-8 text-center">Preparando exportación…</div>}><ImportExportPage /></Suspense>} />
        <Route path="*" element={<Navigate to="/inicio" replace />} />
      </Routes>
      {signOutMutation.error && <p role="alert" className="mx-auto max-w-3xl px-4 py-2 text-sm text-red-800">{signOutMutation.error.message}</p>}
      <BottomNavigation />
    </div>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppModeProvider>
        <AppSecurityProvider>
          <ThemeProvider>
            <AuthProvider>
              <BrowserRouter>
                <Routes>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/registro" element={<RegisterPage />} />
                  <Route path="/recuperar" element={<ForgotPasswordPage />} />
                  <Route path="/*" element={<ProtectedLayout />} />
                </Routes>
              </BrowserRouter>
            </AuthProvider>
          </ThemeProvider>
        </AppSecurityProvider>
      </AppModeProvider>
    </QueryClientProvider>
  )
}
