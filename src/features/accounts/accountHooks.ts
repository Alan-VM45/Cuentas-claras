import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { accountService, type AccountInput } from '../../services/accountService'

export const accountKeys = {
  all: (householdId: string) => ['accounts', householdId] as const,
}

export function useAccounts(householdId: string) {
  return useQuery({
    queryKey: accountKeys.all(householdId),
    queryFn: () => accountService.listWithBalances(householdId),
    enabled: Boolean(householdId),
  })
}

export function useSaveAccount(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ accountId, input }: { accountId?: string; input: AccountInput }) =>
      accountId
        ? accountService.update(householdId, accountId, input)
        : accountService.create(householdId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accountKeys.all(householdId) }),
  })
}

export function useArchiveAccount(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (accountId: string) => accountService.archive(householdId, accountId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accountKeys.all(householdId) }),
  })
}
