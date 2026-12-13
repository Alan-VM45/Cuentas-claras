import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { reminderService, type ReminderInput } from '../../services/reminderService'

export const reminderKeys = {
  all: (householdId: string) => ['reminders', householdId] as const,
}

export function useReminders(householdId: string) {
  return useQuery({
    queryKey: reminderKeys.all(householdId),
    queryFn: () => reminderService.list(householdId),
    enabled: Boolean(householdId),
  })
}

export function useCreateReminder(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ReminderInput) => reminderService.create(householdId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: reminderKeys.all(householdId) }),
  })
}

export function useUpdateReminder(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) => reminderService.setDone(householdId, id, done),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: reminderKeys.all(householdId) }),
  })
}

export function useDeleteReminder(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => reminderService.remove(householdId, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: reminderKeys.all(householdId) }),
  })
}
