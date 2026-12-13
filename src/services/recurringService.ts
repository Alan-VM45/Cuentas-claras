import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  runTransaction,
  setDoc,
  updateDoc,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { RecurringExpense, Transaction } from '../types'
import { DEMO_RECURRING, isDemoMode, rejectDemoWrite } from './demoModeService'

export const recurringService = {
  async list(householdId: string): Promise<RecurringExpense[]> {
    if (isDemoMode()) return DEMO_RECURRING.map((item) => ({ ...item }))
    const snapshot = await getDocs(collection(db, 'households', householdId, 'recurring'))
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as RecurringExpense)
  },

  async save(
    householdId: string,
    recurring: Omit<RecurringExpense, 'id'>,
    id?: string,
  ): Promise<string> {
    if (isDemoMode()) rejectDemoWrite()
    const recurringRef = id
      ? doc(db, 'households', householdId, 'recurring', id)
      : doc(collection(db, 'households', householdId, 'recurring'))
    if (id) await updateDoc(recurringRef, recurring)
    else await setDoc(recurringRef, recurring)
    return recurringRef.id
  },

  async remove(householdId: string, recurringId: string): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    await deleteDoc(doc(db, 'households', householdId, 'recurring', recurringId))
  },

  async registerForMonth(
    householdId: string,
    recurringId: string,
    paidBy: string,
    monthKey: string,
  ): Promise<boolean> {
    if (isDemoMode()) rejectDemoWrite()
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)) {
      throw new Error('El mes debe tener formato AAAA-MM.')
    }
    const recurringRef = doc(db, 'households', householdId, 'recurring', recurringId)
    const year = Number(monthKey.slice(0, 4))
    const monthIndex = Number(monthKey.slice(5, 7)) - 1
    const transactionRef = doc(
      db,
      'households',
      householdId,
      'transactions',
      `recurring-${recurringId}-${monthKey}`,
    )
    return runTransaction(db, async (transaction) => {
      const [templateSnapshot, existingTransaction] = await Promise.all([
        transaction.get(recurringRef),
        transaction.get(transactionRef),
      ])
      if (!templateSnapshot.exists()) throw new Error('No se encontró el gasto recurrente.')
      if (existingTransaction.exists()) return false

      const template = templateSnapshot.data() as Omit<RecurringExpense, 'id'>
      const maxDay = new Date(year, monthIndex + 1, 0).getDate()
      const day = Math.min(template.dayOfMonth, maxDay)
      const date = `${monthKey}-${String(day).padStart(2, '0')}`
      const movement: Omit<Transaction, 'id'> = {
        accountId: template.accountId,
        categoryId: template.categoryId,
        amount: template.amount,
        type: template.type,
        date,
        note: template.note ?? 'Gasto fijo mensual',
        createdBy: paidBy,
        paidBy,
        shared: true,
        receipts: [],
        recurringId,
      }
      transaction.set(transactionRef, movement)
      return true
    })
  },
}
