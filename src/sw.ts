import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { clientsClaim } from 'workbox-core'
import { initializeApp } from 'firebase/app'
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw'

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Parameters<typeof precacheAndRoute>[0]
}

// ---- PWA: precache y navegación offline (lo que antes generaba vite-plugin-pwa) ----
self.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')))

// ---- Notificaciones push (Firebase Cloud Messaging) ----
const firebaseApp = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
})

// Las Cloud Functions mandan mensajes "solo data"; acá armamos la notificación
// que aparece en la barra del teléfono cuando la app está cerrada o en segundo plano.
onBackgroundMessage(getMessaging(firebaseApp), (payload) => {
  const data = payload.data ?? {}
  return self.registration.showNotification(data.title ?? 'Cuentas Claras', {
    body: data.body ?? '',
    icon: '/pwa-192.png',
    badge: '/pwa-192.png',
    tag: data.tag || undefined,
    data: { url: data.url ?? '/inicio' },
  })
})

// Al tocar la notificación: enfocar la app si ya está abierta o abrirla en la pantalla indicada.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL((event.notification.data as { url?: string } | null)?.url ?? '/inicio', self.location.origin).href
  event.waitUntil((async () => {
    const windows = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) as readonly WindowClient[]
    const existing = windows.find((client) => new URL(client.url).origin === self.location.origin)
    if (existing) {
      const focused = await existing.focus()
      await focused.navigate(target).catch(() => undefined)
      return
    }
    await self.clients.openWindow(target)
  })())
})
