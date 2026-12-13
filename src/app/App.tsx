import { Suspense, lazy } from 'react'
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

function ProtectedLayout() {
  const { user, loading, error } = useAuth()
  const navigate = useNavigate()
  const signOutMutation = useMutation({
    mutationFn: authService.signOut,
    onSuccess: () => navigate('/login'),
  })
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
  return (
    <div className="min-h-screen bg-slate-50 pb-[calc(72px+env(safe-area-inset-bottom))]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3 sm:px-6">
          <Link className="flex items-center gap-2 font-extrabold text-slate-900" to="/inicio">
            <img className="h-9 w-9" src="/logo.svg" alt="" />
            <span>Cuentas Claras</span>
          </Link>
          <span className="max-w-[42%] truncate text-sm font-medium text-slate-600">{user.name}</span>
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
    </QueryClientProvider>
  )
}
