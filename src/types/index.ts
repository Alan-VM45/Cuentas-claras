export type AccountType = 'cash' | 'bank' | 'card' | 'mercado_pago'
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
  closingDay?: number
  dueDay?: number
}

export interface Receipt {
  url: string
  publicId: string
  type: 'image' | 'pdf'
  name: string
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
  paidBy: string
  shared: boolean
  receipts: Receipt[]
  installmentPlanId?: string
  recurringId?: string
}

export interface Category {
  id: string
  name: string
  color: string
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

export interface Budget {
  categoryId: string
  monthlyLimit: number
}

export interface Goal {
  id: string
  name: string
  targetAmount: number
  savedAmount: number
  deadline?: string
}

export interface GoalContribution {
  id: string
  amount: number
  date: string
  contributedBy: string
}

export interface InstallmentPlan {
  id: string
  accountId: string
  description: string
  totalAmount: number
  installments: number
  startMonth: string
  categoryId: string
}

export interface Settlement {
  id: string
  fromUid: string
  toUid: string
  amount: number
  date: string
  note?: string
}

export type ReminderType = 'card_due' | 'bill' | 'other'

export interface Reminder {
  id: string
  title: string
  date: string
  amount?: number
  type: ReminderType
  done: boolean
}
