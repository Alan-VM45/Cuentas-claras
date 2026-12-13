import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { installmentPlanService, type InstallmentPlanInput } from '../../services/installmentPlanService'

export const installmentPlanKeys = {
  all: (householdId: string) => ['installment-plans', householdId] as const,
}

export function useInstallmentPlans(householdId: string) {
  return useQuery({
    queryKey: installmentPlanKeys.all(householdId),
    queryFn: () => installmentPlanService.list(householdId),
    enabled: Boolean(householdId),
  })
}

export function useCreateInstallmentPlan(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: InstallmentPlanInput) => installmentPlanService.create(householdId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: installmentPlanKeys.all(householdId) }),
  })
}

export function useMaterializeInstallments(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ plans, uid }: { plans: Parameters<typeof installmentPlanService.materializeDueCharges>[1]; uid: string }) =>
      installmentPlanService.materializeDueCharges(householdId, plans, uid),
    onSuccess: async (created) => {
      if (created > 0) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['transactions', householdId] }),
          queryClient.invalidateQueries({ queryKey: ['accounts', householdId] }),
        ])
      }
    },
  })
}
