import { useMutation, useQuery } from '@tanstack/react-query'
import { householdService } from '../../services/householdService'

export function useHousehold(householdId: string) {
  return useQuery({
    queryKey: ['household', householdId],
    queryFn: () => householdService.getHousehold(householdId),
    enabled: Boolean(householdId),
  })
}

export function useHouseholdMembers(householdId: string) {
  return useQuery({
    queryKey: ['household-members', householdId],
    queryFn: () => householdService.getMembers(householdId),
    enabled: Boolean(householdId),
  })
}

export function useCreateInvite(householdId: string, uid: string) {
  return useMutation({
    mutationFn: () => householdService.createInvite(householdId, uid),
  })
}
