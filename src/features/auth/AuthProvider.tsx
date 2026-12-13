import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { authService } from '../../services/authService'
import type { AppUser } from '../../types'

interface AuthContextValue {
  user: AppUser | null
  loading: boolean
  error: string | null
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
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
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, error }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider.')
  return context
}
