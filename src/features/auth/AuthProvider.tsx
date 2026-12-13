import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { authService } from '../../services/authService'
import { DEMO_USER } from '../../services/demoModeService'
import type { AppUser } from '../../types'
import { useAppMode } from '../settings/AppModeProvider'

interface AuthContextValue {
  user: AppUser | null
  loading: boolean
  error: string | null
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const { demoMode } = useAppMode()
  const [user, setUser] = useState<AppUser | null>(() => demoMode ? DEMO_USER : null)
  const [loading, setLoading] = useState(() => !demoMode)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (demoMode) {
      setUser(DEMO_USER)
      setError(null)
      setLoading(false)
      return
    }
    setUser(null)
    setError(null)
    setLoading(true)
    return authService.subscribe(
      (nextUser) => {
        setUser(nextUser)
        setError(null)
        setLoading(false)
      },
      (authError) => {
        setError(authError.message)
        setLoading(false)
      },
    )
  }, [demoMode])

  const effectiveUser = demoMode ? DEMO_USER : user?.uid === DEMO_USER.uid ? null : user
  return (
    <AuthContext.Provider value={{
      user: effectiveUser,
      loading: demoMode ? false : (user?.uid === DEMO_USER.uid || loading),
      error,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider.')
  return context
}
