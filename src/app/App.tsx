import { QueryClient, QueryClientProvider, useMutation } from '@tanstack/react-query'
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { AuthProvider, useAuth } from '../features/auth/AuthProvider'
import { ForgotPasswordPage, LoadingPage, LoginPage, RegisterPage } from '../features/auth/AuthPages'
import { AccountsPage } from '../features/accounts/AccountsPage'
import { authService } from '../services/authService'

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
})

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
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3 sm:px-6">
          <Link className="flex items-center gap-2 font-extrabold text-slate-900" to="/cuentas">
            <img className="h-9 w-9" src="/logo.svg" alt="" />
            <span>Cuentas Claras</span>
          </Link>
          <button
            className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
            disabled={signOutMutation.isPending}
            onClick={() => signOutMutation.mutate()}
          >
            {signOutMutation.isPending ? 'Saliendo…' : 'Salir'}
          </button>
        </div>
      </header>
      <Routes>
        <Route path="/cuentas" element={<AccountsPage />} />
        <Route path="*" element={<Navigate to="/cuentas" replace />} />
      </Routes>
    </div>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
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
    </QueryClientProvider>
  )
}
