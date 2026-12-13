import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { recurringService } from '../../services/recurringService'
import type { RecurringExpense } from '../../types'

export const recurringKeys = {
  all: (householdId: string) => ['recurring', householdId] as const,
}

export function useRecurring(householdId: string) {
  return useQuery({
    queryKey: recurringKeys.all(householdId),
    queryFn: () => recurringService.list(householdId),
    enabled: Boolean(householdId),
  })
}

export function useSaveRecurring(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: Omit<RecurringExpense, 'id'> }) =>
      recurringService.save(householdId, input, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recurringKeys.all(householdId) }),
  })
}

export function useDeleteRecurring(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => recurringService.remove(householdId, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recurringKeys.all(householdId) }),
  })
}

export function useRegisterRecurring(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, uid, month }: { id: string; uid: string; month: string }) =>
      recurringService.registerForMonth(householdId, id, uid, month),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: recurringKeys.all(householdId) }),
        queryClient.invalidateQueries({ queryKey: ['transactions', householdId] }),
        queryClient.invalidateQueries({ queryKey: ['accounts', householdId] }),
      ])
    },
  })
}
