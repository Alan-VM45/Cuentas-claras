import { useAppMode } from '../settings/AppModeProvider'
import {
  useNotificationPreferences,
  usePushSupport,
  usePushToggle,
  useSaveNotificationPreferences,
} from './notificationHooks'
import { DEFAULT_NOTIFICATION_PREFERENCES, type NotificationPreferences } from '../../services/notificationService'

const options: { key: 'newTransactions' | 'dueReminders' | 'inactivity'; title: string; description: string }[] = [
  { key: 'dueReminders', title: 'Vencimientos', description: 'Recordatorios, tarjetas y gastos fijos que vencen pronto.' },
  { key: 'newTransactions', title: 'Movimientos del hogar', description: 'Resumen cada 15–30 minutos cuando otro integrante carga gastos o ingresos.' },
  { key: 'inactivity', title: 'Si no abrís la app', description: 'Un recordatorio para anotar gastos después de 3 días sin entrar.' },
]

export function NotificationSettings({ uid }: { uid: string }) {
  const { demoMode } = useAppMode()
  const support = usePushSupport()
  const push = usePushToggle(uid)
  const preferencesQuery = useNotificationPreferences(uid)
  const save = useSaveNotificationPreferences(uid)
  const preferences = preferencesQuery.data ?? DEFAULT_NOTIFICATION_PREFERENCES

  function update(patch: Partial<NotificationPreferences>) {
    save.mutate({ ...preferences, ...patch })
  }

  return (
    <section className="mt-5 border-t border-slate-200 pt-5">
      <h3 className="text-lg font-bold">Notificaciones</h3>
      <p className="mt-1 text-sm leading-6 text-slate-600">Recibí avisos en la barra de notificaciones del teléfono, aunque la app esté cerrada.</p>

      {demoMode ? (
        <p className="mt-3 text-sm text-slate-600">No disponible en modo demo.</p>
      ) : support === null ? (
        <p role="status" className="mt-3 text-sm text-slate-600">Comprobando compatibilidad…</p>
      ) : support === 'missing-config' ? (
        <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Falta configurar <code>VITE_FIREBASE_VAPID_KEY</code> en el archivo <code>.env</code>.</p>
      ) : support === 'ios-needs-install' ? (
        <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">En iPhone las notificaciones funcionan solo con la app instalada: en Safari tocá <strong>Compartir → Agregar a pantalla de inicio</strong> y abrila desde ahí.</p>
      ) : support === 'unsupported' ? (
        <p className="mt-3 text-sm text-slate-600">Este navegador no admite notificaciones push.</p>
      ) : (
        <>
          <label className="mt-4 flex items-center justify-between gap-4 rounded-xl bg-slate-50 p-3 font-semibold">
            <span>{push.enabled ? 'Activadas en este dispositivo' : 'Activar en este dispositivo'}</span>
            <input
              className="h-6 w-6 accent-teal-700"
              type="checkbox"
              checked={push.enabled}
              disabled={push.isPending}
              onChange={(event) => push.toggle(event.target.checked)}
            />
          </label>
          {push.error && <p role="alert" className="mt-2 text-sm text-red-800">{push.error.message}</p>}

          {push.enabled && (
            <div className="mt-3 space-y-2">
              {options.map((option) => (
                <label key={option.key} className="flex items-start justify-between gap-4 py-2">
                  <span>
                    <strong className="block text-sm">{option.title}</strong>
                    <small className="block text-sm text-slate-600">{option.description}</small>
                  </span>
                  <input
                    className="mt-1 h-5 w-5 shrink-0 accent-teal-700"
                    type="checkbox"
                    checked={preferences[option.key]}
                    disabled={preferencesQuery.isPending}
                    onChange={(event) => {
                      const patch: Partial<NotificationPreferences> = {}
                      patch[option.key] = event.target.checked
                      update(patch)
                    }}
                  />
                </label>
              ))}
              {preferences.dueReminders && (
                <label className="block text-sm font-semibold text-slate-700">
                  Avisar vencimientos con anticipación
                  <select
                    className="form-input"
                    value={preferences.daysBefore}
                    onChange={(event) => update({ daysBefore: Number(event.target.value) })}
                  >
                    <option value={1}>Solo el día anterior y el mismo día</option>
                    <option value={2}>2 días antes</option>
                    <option value={3}>3 días antes</option>
                    <option value={5}>5 días antes</option>
                    <option value={7}>1 semana antes</option>
                  </select>
                </label>
              )}
              {save.error && <p role="alert" className="text-sm text-red-800">{save.error.message}</p>}
            </div>
          )}
        </>
      )}
    </section>
  )
}
