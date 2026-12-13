import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { pinService } from '../../services/pinService'

const privacyStorageKey = 'cuentas-claras-privacy-hidden'
const privacyRevealUntilKey = 'cuentas-claras-privacy-reveal-until'
const inactivityDelay = 60_000

interface AppSecurityContextValue {
  privacyHidden: boolean
  togglePrivacy: () => void
  pinConfigured: boolean
  pinLocked: boolean
  setPin: (pin: string) => Promise<void>
  removePin: () => void
  unlockPin: (pin: string) => Promise<boolean>
  forgetPin: () => void
}

const AppSecurityContext = createContext<AppSecurityContextValue | null>(null)

function storedPrivacy(): boolean {
  if (localStorage.getItem(privacyStorageKey) === 'true') return true
  const revealUntil = Number(localStorage.getItem(privacyRevealUntilKey))
  if (localStorage.getItem(privacyStorageKey) === 'false' && revealUntil > 0 && Date.now() >= revealUntil) {
    localStorage.setItem(privacyStorageKey, 'true')
    localStorage.removeItem(privacyRevealUntilKey)
    return true
  }
  return false
}

export function AppSecurityProvider({ children }: { children: ReactNode }) {
  const [privacyHidden, setPrivacyHidden] = useState(storedPrivacy)
  const [pinConfigured, setPinConfigured] = useState(pinService.isConfigured)
  const [pinLocked, setPinLocked] = useState(pinService.isConfigured)
  const rehideAfterReveal = useRef(!privacyHidden && Boolean(localStorage.getItem(privacyRevealUntilKey)))
  const lastActivity = useRef(
    rehideAfterReveal.current
      ? Number(localStorage.getItem(privacyRevealUntilKey)) - inactivityDelay
      : Date.now(),
  )

  const savePrivacy = useCallback((hidden: boolean) => {
    localStorage.setItem(privacyStorageKey, String(hidden))
    if (hidden) localStorage.removeItem(privacyRevealUntilKey)
    setPrivacyHidden(hidden)
  }, [])

  const togglePrivacy = useCallback(() => {
    const reveal = privacyHidden
    rehideAfterReveal.current = reveal
    lastActivity.current = Date.now()
    savePrivacy(!privacyHidden)
    if (reveal) localStorage.setItem(privacyRevealUntilKey, String(lastActivity.current + inactivityDelay))
  }, [privacyHidden, savePrivacy])

  const setPin = useCallback(async (pin: string) => {
    await pinService.set(pin)
    setPinConfigured(true)
    setPinLocked(false)
  }, [])

  const removePin = useCallback(() => {
    pinService.clear()
    setPinConfigured(false)
    setPinLocked(false)
  }, [])

  const unlockPin = useCallback(async (pin: string) => {
    const valid = await pinService.verify(pin)
    if (valid) setPinLocked(false)
    return valid
  }, [])

  const forgetPin = useCallback(() => {
    pinService.clear()
    setPinConfigured(false)
    setPinLocked(false)
  }, [])

  useEffect(() => {
    if (!rehideAfterReveal.current || privacyHidden) return
    let timer: number | undefined
    const scheduleRehide = () => {
      if (timer !== undefined) window.clearTimeout(timer)
      const remaining = Math.max(0, inactivityDelay - (Date.now() - lastActivity.current))
      timer = window.setTimeout(() => {
        rehideAfterReveal.current = false
        savePrivacy(true)
      }, remaining)
    }
    const onActivity = () => {
      lastActivity.current = Date.now()
      localStorage.setItem(privacyRevealUntilKey, String(lastActivity.current + inactivityDelay))
      scheduleRehide()
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastActivity.current >= inactivityDelay) {
        rehideAfterReveal.current = false
        savePrivacy(true)
      }
    }
    const events: Array<keyof DocumentEventMap> = ['pointerdown', 'keydown', 'touchstart', 'scroll', 'mousemove']
    events.forEach((event) => document.addEventListener(event, onActivity, { passive: true }))
    document.addEventListener('visibilitychange', onVisibilityChange)
    scheduleRehide()
    return () => {
      if (timer !== undefined) window.clearTimeout(timer)
      events.forEach((event) => document.removeEventListener(event, onActivity))
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [privacyHidden, savePrivacy])

  useEffect(() => {
    let backgroundedAt: number | null = null
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        backgroundedAt = Date.now()
      } else if (backgroundedAt !== null) {
        if (Date.now() - backgroundedAt >= inactivityDelay && pinService.isConfigured()) setPinLocked(true)
        backgroundedAt = null
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [])

  const value = useMemo(() => ({
    privacyHidden,
    togglePrivacy,
    pinConfigured,
    pinLocked,
    setPin,
    removePin,
    unlockPin,
    forgetPin,
  }), [privacyHidden, togglePrivacy, pinConfigured, pinLocked, setPin, removePin, unlockPin, forgetPin])

  return <AppSecurityContext.Provider value={value}>{children}</AppSecurityContext.Provider>
}

export function useAppSecurity(): AppSecurityContextValue {
  const context = useContext(AppSecurityContext)
  if (!context) throw new Error('useAppSecurity debe usarse dentro de AppSecurityProvider.')
  return context
}
