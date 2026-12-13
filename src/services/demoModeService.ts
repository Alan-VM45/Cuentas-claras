import type {
  Account,
  AppUser,
  Budget,
  Category,
  Goal,
  GoalContribution,
  Household,
  HouseholdMember,
  InstallmentPlan,
  Receipt,
  RecurringExpense,
  Reminder,
  Settlement,
  Transaction,
} from '../types'

const demoStorageKey = 'cuentas-claras-demo'

export const DEMO_HOUSEHOLD_ID = 'demo-household'

export const DEMO_USER: AppUser = {
  uid: 'demo-owner',
  name: 'Familia Demo',
  email: 'demo@cuentasclaras.local',
  householdId: DEMO_HOUSEHOLD_ID,
}

export const DEMO_HOUSEHOLD: Household = {
  id: DEMO_HOUSEHOLD_ID,
  name: 'Hogar de ejemplo',
  ownerId: DEMO_USER.uid,
}

export const DEMO_MEMBERS: HouseholdMember[] = [
  { uid: DEMO_USER.uid, name: 'Alex', role: 'owner' },
  { uid: 'demo-member-sam', name: 'Sam', role: 'member' },
]

export const DEMO_CATEGORIES: Category[] = [
  { id: 'demo-food', name: 'Alimentos', color: '#14b8a6' },
  { id: 'demo-home', name: 'Hogar', color: '#f59e0b' },
  { id: 'demo-transport', name: 'Transporte', color: '#3b82f6' },
  { id: 'demo-health', name: 'Salud', color: '#ef4444' },
  { id: 'demo-fun', name: 'Entretenimiento', color: '#ec4899' },
  { id: 'demo-salary', name: 'Sueldo', color: '#16a34a' },
]

export const DEMO_ACCOUNTS: Account[] = [
  { id: 'demo-cash', name: 'Efectivo', type: 'cash', initialBalance: 42000 },
  { id: 'demo-bank', name: 'Cuenta conjunta', type: 'bank', initialBalance: 380000 },
  { id: 'demo-mercado-pago', name: 'Mercado Pago', type: 'mercado_pago', initialBalance: 95000 },
  { id: 'demo-card-alex', name: 'Visa Alex', type: 'card', ownerId: DEMO_USER.uid, initialBalance: 0, closingDay: 18, dueDay: 5 },
  { id: 'demo-card-sam', name: 'Mastercard Sam', type: 'card', ownerId: 'demo-member-sam', initialBalance: 0, closingDay: 24, dueDay: 12 },
]

function monthDate(offset: number, day: number): string {
  const date = new Date()
  date.setDate(1)
  date.setMonth(date.getMonth() + offset)
  date.setDate(Math.min(day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()))
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const emptyReceipts: Receipt[] = []

export const DEMO_TRANSACTIONS: Transaction[] = Array.from({ length: 12 }, (_, index): Transaction[] => {
  const offset = index - 11
  const monthId = monthDate(offset, 1).slice(0, 7)
  return [
    {
      id: `demo-income-${monthId}`,
      accountId: 'demo-bank',
      categoryId: 'demo-salary',
      amount: 920000 + (index % 3) * 15000,
      type: 'income',
      date: monthDate(offset, 2),
      note: 'Ingreso mensual',
      createdBy: DEMO_USER.uid,
      paidBy: DEMO_USER.uid,
      shared: true,
      receipts: emptyReceipts,
    },
    {
      id: `demo-food-${monthId}`,
      accountId: 'demo-card-alex',
      categoryId: 'demo-food',
      amount: 125000 + (index % 4) * 6500,
      type: 'expense',
      date: monthDate(offset, 7),
      note: 'Compras del supermercado',
      createdBy: DEMO_USER.uid,
      paidBy: DEMO_USER.uid,
      shared: true,
      receipts: emptyReceipts,
    },
    {
      id: `demo-home-${monthId}`,
      accountId: 'demo-bank',
      categoryId: 'demo-home',
      amount: 187000,
      type: 'expense',
      date: monthDate(offset, 12),
      note: 'Alquiler y servicios',
      createdBy: DEMO_USER.uid,
      paidBy: 'demo-member-sam',
      shared: true,
      receipts: emptyReceipts,
    },
    {
      id: `demo-transfer-${monthId}`,
      accountId: 'demo-mercado-pago',
      categoryId: 'demo-food',
      amount: 14000 + (index % 2) * 2500,
      type: 'expense',
      date: monthDate(offset, 10),
      note: 'Compra con transferencia',
      createdBy: DEMO_USER.uid,
      paidBy: DEMO_USER.uid,
      shared: true,
      receipts: emptyReceipts,
    },
    {
      id: `demo-transport-${monthId}`,
      accountId: 'demo-card-sam',
      categoryId: 'demo-transport',
      amount: 38000 + (index % 3) * 3000,
      type: 'expense',
      date: monthDate(offset, 16),
      note: 'Transporte y combustible',
      createdBy: DEMO_USER.uid,
      paidBy: 'demo-member-sam',
      shared: false,
      receipts: emptyReceipts,
    },
  ]
}).flat()

export const DEMO_BUDGETS: Budget[] = [
  { categoryId: 'demo-food', monthlyLimit: 180000 },
  { categoryId: 'demo-transport', monthlyLimit: 60000 },
  { categoryId: 'demo-fun', monthlyLimit: 45000 },
]

export const DEMO_GOALS: Goal[] = [
  { id: 'demo-goal-emergency', name: 'Fondo de emergencia', targetAmount: 1500000, savedAmount: 720000, deadline: '2027-12-31' },
  { id: 'demo-goal-trip', name: 'Vacaciones', targetAmount: 900000, savedAmount: 385000 },
]

export const DEMO_GOAL_CONTRIBUTIONS: GoalContribution[] = [
  { id: 'demo-contribution-1', amount: 45000, date: monthDate(-1, 10), contributedBy: DEMO_USER.uid },
  { id: 'demo-contribution-2', amount: 30000, date: monthDate(0, 4), contributedBy: 'demo-member-sam' },
]

export const DEMO_RECURRING: RecurringExpense[] = [
  { id: 'demo-recurring-electricity', accountId: 'demo-bank', categoryId: 'demo-home', amount: 32000, type: 'expense', dayOfMonth: 8, note: 'Electricidad' },
  { id: 'demo-recurring-internet', accountId: 'demo-bank', categoryId: 'demo-home', amount: 22000, type: 'expense', dayOfMonth: 14, note: 'Internet' },
]

export const DEMO_INSTALLMENT_PLANS: InstallmentPlan[] = [
  { id: 'demo-plan-appliance', accountId: 'demo-card-alex', description: 'Electrodoméstico', totalAmount: 480000, installments: 12, startMonth: monthDate(-4, 1).slice(0, 7), categoryId: 'demo-home' },
]

function futureDate(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export const DEMO_REMINDERS: Reminder[] = [
  { id: 'demo-reminder-card', title: 'Vencimiento Visa Alex', date: futureDate(4), amount: 84000, type: 'card_due', done: false },
  { id: 'demo-reminder-internet', title: 'Pagar internet', date: futureDate(8), amount: 22000, type: 'bill', done: false },
]

export const DEMO_SETTLEMENTS: Settlement[] = [
  { id: 'demo-settlement-1', fromUid: 'demo-member-sam', toUid: DEMO_USER.uid, amount: 42000, date: monthDate(0, 3), note: 'Gastos compartidos' },
]

export function isDemoMode(): boolean {
  return localStorage.getItem(demoStorageKey) === 'true'
}

export function setDemoMode(enabled: boolean): void {
  if (enabled) localStorage.setItem(demoStorageKey, 'true')
  else localStorage.removeItem(demoStorageKey)
}

export function rejectDemoWrite(): never {
  throw new Error('Esta acción no está disponible en modo demo. Tus datos de ejemplo no se guardan.')
}
