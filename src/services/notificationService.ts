import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { deleteToken, getMessaging, getToken, isSupported, onMessage, type Messaging } from 'firebase/messaging'
import { app, db } from '../lib/firebase'
import { isDemoMode, rejectDemoWrite } from './demoModeService'

export interface NotificationPreferences {
  /** Avisar cuando otro integrante del hogar carga un gasto o ingreso. */
  newTransactions: boolean
  /** Avisar recordatorios, vencimientos de tarjetas y gastos fijos del día. */
  dueReminders: boolean
  /** Avisar si pasan varios días sin abrir la app. */
  inactivity: boolean
  /** Con cuántos días de anticipación avisar un vencimiento (además de "mañana" y "hoy"). */
  daysBefore: number
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  newTransactions: true,
  dueReminders: true,
  inactivity: true,
  daysBefore: 3,
}

export type PushSupport = 'supported' | 'unsupported' | 'ios-needs-install' | 'missing-config'

const VAPID_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined
const TOKEN_STORAGE_KEY = 'cuentas-claras:push-token'

let messagingPromise: Promise<Messaging | null> | null = null

function getMessagingInstance(): Promise<Messaging | null> {
  messagingPromise ??= isSupported()
    .then((supported) => (supported ? getMessaging(app) : null))
    .catch(() => null)
  return messagingPromise
}

function isIOS(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || ('standalone' in navigator && (navigator as Navigator & { standalone?: boolean }).standalone === true)
}

function settingsRef(uid: string) {
  return doc(db, 'users', uid, 'notificationSettings', 'main')
}

function tokenRef(uid: string, token: string) {
  return doc(db, 'users', uid, 'pushTokens', token)
}

function storedToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

function storeToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token)
    else localStorage.removeItem(TOKEN_STORAGE_KEY)
  } catch {
    // El almacenamiento local puede no estar disponible (modo privado); no es crítico.
  }
}

async function readToken(): Promise<string> {
  const messaging = await getMessagingInstance()
  if (!messaging || !VAPID_KEY) throw new Error('Este dispositivo no admite notificaciones push.')
  const registration = await navigator.serviceWorker.ready
  return getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration })
}

export const notificationService = {
  async support(): Promise<PushSupport> {
    if (!VAPID_KEY) return 'missing-config'
    if (!('Notification' in window) || !('serviceWorker' in navigator)) {
      return isIOS() && !isStandalone() ? 'ios-needs-install' : 'unsupported'
    }
    if (isIOS() && !isStandalone()) return 'ios-needs-install'
    return (await getMessagingInstance()) ? 'supported' : 'unsupported'
  },

  permission(): NotificationPermission | 'unsupported' {
    return 'Notification' in window ? Notification.permission : 'unsupported'
  },

  /** true si este dispositivo tiene un token registrado y el permiso concedido. */
  isEnabledOnThisDevice(): boolean {
    return this.permission() === 'granted' && storedToken() !== null
  },

  async enable(uid: string): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      throw new Error(permission === 'denied'
        ? 'Bloqueaste las notificaciones. Habilitalas desde los ajustes del navegador o del teléfono.'
        : 'No se otorgó el permiso para notificaciones.')
    }
    const token = await readToken()
    await setDoc(tokenRef(uid, token), {
      token,
      userAgent: navigator.userAgent.slice(0, 300),
      updatedAt: serverTimestamp(),
    })
    storeToken(token)
  },

  async disable(uid: string): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    const token = storedToken()
    if (token) await deleteDoc(tokenRef(uid, token)).catch(() => undefined)
    const messaging = await getMessagingInstance()
    if (messaging) await deleteToken(messaging).catch(() => undefined)
    storeToken(null)
  },

  /** Renueva el token si cambió (FCM puede rotarlo) y lo vuelve a guardar. */
  async refreshToken(uid: string): Promise<void> {
    if (isDemoMode() || !this.isEnabledOnThisDevice()) return
    const previous = storedToken()
    const token = await readToken()
    if (previous && previous !== token) await deleteDoc(tokenRef(uid, previous)).catch(() => undefined)
    await setDoc(tokenRef(uid, token), {
      token,
      userAgent: navigator.userAgent.slice(0, 300),
      updatedAt: serverTimestamp(),
    })
    storeToken(token)
  },

  async getPreferences(uid: string): Promise<NotificationPreferences> {
    if (isDemoMode()) return { ...DEFAULT_NOTIFICATION_PREFERENCES }
    const snapshot = await getDoc(settingsRef(uid))
    const data = snapshot.data() ?? {}
    return {
      newTransactions: typeof data.newTransactions === 'boolean' ? data.newTransactions : DEFAULT_NOTIFICATION_PREFERENCES.newTransactions,
      dueReminders: typeof data.dueReminders === 'boolean' ? data.dueReminders : DEFAULT_NOTIFICATION_PREFERENCES.dueReminders,
      inactivity: typeof data.inactivity === 'boolean' ? data.inactivity : DEFAULT_NOTIFICATION_PREFERENCES.inactivity,
      daysBefore: typeof data.daysBefore === 'number' ? data.daysBefore : DEFAULT_NOTIFICATION_PREFERENCES.daysBefore,
    }
  },

  async savePreferences(uid: string, preferences: NotificationPreferences): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    await setDoc(settingsRef(uid), preferences, { merge: true })
  },

  /** Registra que el usuario abrió la app (para el aviso de inactividad). */
  async touchActivity(uid: string): Promise<void> {
    if (isDemoMode()) return
    await setDoc(settingsRef(uid), { lastActiveAt: serverTimestamp() }, { merge: true })
  },

  /**
   * Con la app abierta, FCM no muestra nada por su cuenta: reenviamos el mensaje
   * al service worker para que igual aparezca en la barra de notificaciones.
   */
  async listenForeground(): Promise<() => void> {
    const messaging = await getMessagingInstance()
    if (!messaging) return () => undefined
    return onMessage(messaging, (payload) => {
      const data = payload.data ?? {}
      void navigator.serviceWorker.ready.then((registration) => registration.showNotification(data.title ?? 'Cuentas Claras', {
        body: data.body ?? '',
        icon: '/pwa-192.png',
        badge: '/pwa-192.png',
        tag: data.tag || undefined,
        data: { url: data.url ?? '/inicio' },
      }))
    })
  },
}
