import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { goalService, type GoalInput } from '../../services/goalService'
import type { GoalContribution } from '../../types'

export const goalKeys = {
  all: (householdId: string) => ['goals', householdId] as const,
  contributions: (householdId: string, goalId: string) => ['goal-contributions', householdId, goalId] as const,
}

export function useGoals(householdId: string) {
  return useQuery({
    queryKey: goalKeys.all(householdId),
    queryFn: () => goalService.list(householdId),
    enabled: Boolean(householdId),
  })
}

export function useGoalContributions(householdId: string, goalId: string) {
  return useQuery({
    queryKey: goalKeys.contributions(householdId, goalId),
    queryFn: () => goalService.listContributions(householdId, goalId),
    enabled: Boolean(householdId && goalId),
  })
}

export function useSaveGoal(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: GoalInput }) => goalService.save(householdId, input, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: goalKeys.all(householdId) }),
  })
}

export function useDeleteGoal(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (goalId: string) => goalService.remove(householdId, goalId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: goalKeys.all(householdId) }),
  })
}

export function useContributeToGoal(householdId: string, goalId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (contribution: Omit<GoalContribution, 'id'>) =>
      goalService.contribute(householdId, goalId, contribution),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: goalKeys.all(householdId) }),
        queryClient.invalidateQueries({ queryKey: goalKeys.contributions(householdId, goalId) }),
      ])
    },
  })
}
