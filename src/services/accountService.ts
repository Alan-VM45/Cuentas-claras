import {
  collection,
  deleteField,
  doc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Account, AccountType } from '../types'
import { DEMO_ACCOUNTS, isDemoMode, rejectDemoWrite } from './demoModeService'
import { transactionService } from './transactionService'

export interface AccountInput {
  name: string
  type: AccountType
  ownerId?: string
  initialBalance: number
  closingDay?: number
  dueDay?: number
}

export interface AccountWithBalance extends Account {
  currentBalance: number
}

export const accountService = {
  async list(householdId: string): Promise<Account[]> {
    if (isDemoMode()) return DEMO_ACCOUNTS.map((account) => ({ ...account }))
    const accountsQuery = query(
      collection(db, 'households', householdId, 'accounts'),
      orderBy('name'),
    )
    const snapshot = await getDocs(accountsQuery)
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as Account)
  },

  async listWithBalances(householdId: string): Promise<AccountWithBalance[]> {
    const accounts = await this.list(householdId)
    return Promise.all(
      accounts.map(async (account) => {
        const transactions = await transactionService.listForAccount(householdId, account.id)
        const currentBalance = transactions.reduce(
          (balance, transaction) =>
            balance + (transaction.type === 'income' ? transaction.amount : -transaction.amount),
          account.initialBalance,
        )
        return { ...account, currentBalance }
      }),
    )
  },

  async create(householdId: string, input: AccountInput): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    const accountRef = doc(collection(db, 'households', householdId, 'accounts'))
    await setDoc(accountRef, {
      name: input.name,
      type: input.type,
      ...(input.ownerId ? { ownerId: input.ownerId } : {}),
      initialBalance: input.initialBalance,
      archived: false,
      ...(input.type === 'card' ? { closingDay: input.closingDay, dueDay: input.dueDay } : {}),
    })
  },

  async update(householdId: string, accountId: string, input: AccountInput): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    await updateDoc(doc(db, 'households', householdId, 'accounts', accountId), {
      name: input.name,
      type: input.type,
      initialBalance: input.initialBalance,
      ...(input.type === 'card'
        ? { closingDay: input.closingDay, dueDay: input.dueDay }
        : { closingDay: deleteField(), dueDay: deleteField() }),
    })
  },

  async archive(householdId: string, accountId: string): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    await updateDoc(doc(db, 'households', householdId, 'accounts', accountId), { archived: true })
  },
}
