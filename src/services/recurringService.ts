import { collection, doc, getDocs, setDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { RecurringExpense } from '../types'

export const recurringService = {
  async list(householdId: string): Promise<RecurringExpense[]> {
    const snapshot = await getDocs(collection(db, 'households', householdId, 'recurring'))
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as RecurringExpense)
  },

  async save(householdId: string, recurring: Omit<RecurringExpense, 'id'>, id?: string): Promise<string> {
    const recurringRef = id
      ? doc(db, 'households', householdId, 'recurring', id)
      : doc(collection(db, 'households', householdId, 'recurring'))
    await setDoc(recurringRef, recurring)
    return recurringRef.id
  },
}
