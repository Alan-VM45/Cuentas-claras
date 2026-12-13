import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { settlementService, type SettlementInput } from '../../services/settlementService'

export const settlementKeys = {
  all: (householdId: string) => ['settlements', householdId] as const,
}

export function useSettlements(householdId: string) {
  return useQuery({
    queryKey: settlementKeys.all(householdId),
    queryFn: () => settlementService.list(householdId),
    enabled: Boolean(householdId),
  })
}

export function useCreateSettlement(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: SettlementInput) => settlementService.create(householdId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: settlementKeys.all(householdId) }),
  })
}
