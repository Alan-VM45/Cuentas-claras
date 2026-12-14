import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  notificationService,
  type NotificationPreferences,
  type PushSupport,
} from '../../services/notificationService'

export function usePushSupport(): PushSupport | null {
  const [support, setSupport] = useState<PushSupport | null>(null)
  useEffect(() => {
    let active = true
    void notificationService.support().then((value) => {
      if (active) setSupport(value)
    })
    return () => {
      active = false
    }
  }, [])
  return support
}

export function useNotificationPreferences(uid: string) {
  return useQuery({
    queryKey: ['notificationPreferences', uid],
    queryFn: () => notificationService.getPreferences(uid),
    enabled: Boolean(uid),
  })
}

export function useSaveNotificationPreferences(uid: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (preferences: NotificationPreferences) => notificationService.savePreferences(uid, preferences),
    onMutate: (preferences) => {
      queryClient.setQueryData(['notificationPreferences', uid], preferences)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['notificationPreferences', uid] }),
  })
}

export function usePushToggle(uid: string) {
  const [enabled, setEnabled] = useState(() => notificationService.isEnabledOnThisDevice())
  const mutation = useMutation({
    mutationFn: async (next: boolean) => {
      if (next) await notificationService.enable(uid)
      else await notificationService.disable(uid)
      return next
    },
    onSuccess: setEnabled,
  })
  return { enabled, toggle: mutation.mutate, ...mutation }
}

/**
 * Se monta una vez dentro del layout autenticado: registra actividad,
 * renueva el token push y muestra las notificaciones con la app abierta.
 */
export function useNotificationBridge(uid: string | undefined) {
  useEffect(() => {
    if (!uid) return
    void notificationService.touchActivity(uid).catch(() => undefined)
    void notificationService.refreshToken(uid).catch(() => undefined)
    let unsubscribe: (() => void) | undefined
    let active = true
    void notificationService.listenForeground().then((stop) => {
      if (active) unsubscribe = stop
      else stop()
    })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [uid])
}
