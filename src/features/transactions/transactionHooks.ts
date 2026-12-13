import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { categoryService } from '../../services/categoryService'
import { transactionService, type TransactionInput } from '../../services/transactionService'

export const transactionKeys = {
  all: (householdId: string) => ['transactions', householdId] as const,
  categories: (householdId: string) => ['categories', householdId] as const,
}

export function useTransactions(householdId: string) {
  return useQuery({
    queryKey: transactionKeys.all(householdId),
    queryFn: () => transactionService.list(householdId),
    enabled: Boolean(householdId),
  })
}

export function useCategories(householdId: string) {
  return useQuery({
    queryKey: transactionKeys.categories(householdId),
    queryFn: () => categoryService.list(householdId),
    enabled: Boolean(householdId),
  })
}

export function useSaveTransaction(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: TransactionInput }) => {
      if (id) {
        await transactionService.update(householdId, id, input)
        return id
      }
      return transactionService.create(householdId, input)
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: transactionKeys.all(householdId) }),
        queryClient.invalidateQueries({ queryKey: ['accounts', householdId] }),
      ])
    },
  })
}

export function useDeleteTransaction(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => transactionService.remove(householdId, id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: transactionKeys.all(householdId) }),
        queryClient.invalidateQueries({ queryKey: ['accounts', householdId] }),
      ])
    },
  })
}

export function useEditCategory(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      categoryId,
      input,
    }: {
      categoryId: string
      input: { name: string; color: string }
    }) => categoryService.update(householdId, categoryId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: transactionKeys.categories(householdId) }),
  })
}

export function useCreateCategory(householdId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { name: string; color: string }) => categoryService.create(householdId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: transactionKeys.categories(householdId) }),
  })
}
