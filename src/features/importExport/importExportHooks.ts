import { useMutation, useQueryClient } from '@tanstack/react-query'
import { importExportService } from '../../services/importExportService'
import type { Account, AppUser, Category, HouseholdMember } from '../../types'

export function useInspectImport() {
  return useMutation({
    mutationFn: ({
      file,
      accounts,
      categories,
      members,
      user,
    }: {
      file: File
      accounts: Account[]
      categories: Category[]
      members: HouseholdMember[]
      user: Pick<AppUser, 'uid'>
    }) => importExportService.inspectTransactionsFile(file, accounts, categories, members, user),
  })
}

export function useImportTransactions(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (items: Parameters<typeof importExportService.importTransactions>[1]) =>
      importExportService.importTransactions(householdId, items),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['transactions', householdId] }),
        queryClient.invalidateQueries({ queryKey: ['accounts', householdId] }),
      ])
    },
  })
}
