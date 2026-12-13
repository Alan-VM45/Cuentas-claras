import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { budgetService } from '../../services/budgetService'
import type { Budget } from '../../types'

export const budgetKeys = {
  all: (householdId: string) => ['budgets', householdId] as const,
}

export function useBudgets(householdId: string) {
  return useQuery({
    queryKey: budgetKeys.all(householdId),
    queryFn: () => budgetService.list(householdId),
    enabled: Boolean(householdId),
  })
}

export function useSaveBudget(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (budget: Budget) => budgetService.save(householdId, budget),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: budgetKeys.all(householdId) }),
  })
}

export function useDeleteBudget(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (categoryId: string) => budgetService.remove(householdId, categoryId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: budgetKeys.all(householdId) }),
  })
}
