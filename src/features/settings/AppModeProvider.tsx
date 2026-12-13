import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { isDemoMode, setDemoMode as persistDemoMode } from '../../services/demoModeService'

interface AppModeContextValue {
  demoMode: boolean
  setDemoMode: (enabled: boolean) => void
}

const AppModeContext = createContext<AppModeContextValue | null>(null)

export function AppModeProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [demoMode, setDemoModeState] = useState(isDemoMode)
  const setDemoMode = useCallback((enabled: boolean) => {
    persistDemoMode(enabled)
    queryClient.clear()
    setDemoModeState(enabled)
  }, [queryClient])
  const value = useMemo(() => ({ demoMode, setDemoMode }), [demoMode, setDemoMode])

  return <AppModeContext.Provider value={value}>{children}</AppModeContext.Provider>
}

export function useAppMode(): AppModeContextValue {
  const context = useContext(AppModeContext)
  if (!context) throw new Error('useAppMode debe usarse dentro de AppModeProvider.')
  return context
}
