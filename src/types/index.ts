export type AccountType = 'cash' | 'bank' | 'card'
export type TransactionType = 'expense' | 'income'
export type MemberRole = 'owner' | 'member'

export interface AppUser {
  uid: string
  name: string
  email: string
  householdId: string
}

export interface Household {
  id: string
  name: string
  ownerId: string
}

export interface HouseholdMember {
  uid: string
  name: string
  role: MemberRole
  code?: string
}

export interface Account {
  id: string
  name: string
  type: AccountType
  ownerId?: string
  initialBalance: number
  archived?: boolean
}

export interface Transaction {
  id: string
  accountId: string
  categoryId: string
  amount: number
  type: TransactionType
  date: string
  note?: string
  createdBy: string
}

export interface RecurringExpense {
  id: string
  accountId: string
  categoryId: string
  amount: number
  type: TransactionType
  dayOfMonth: number
  note?: string
}
