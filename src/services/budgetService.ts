import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Budget } from '../types'

export const budgetService = {
  async list(householdId: string): Promise<Budget[]> {
    const snapshot = await getDocs(collection(db, 'households', householdId, 'budgets'))
    return snapshot.docs.map((item) => ({
      categoryId: item.id,
      monthlyLimit: Number(item.data().monthlyLimit ?? 0),
    }))
  },

  async save(householdId: string, budget: Budget): Promise<void> {
    await setDoc(doc(db, 'households', householdId, 'budgets', budget.categoryId), {
      monthlyLimit: budget.monthlyLimit,
    })
  },

  async remove(householdId: string, categoryId: string): Promise<void> {
    await deleteDoc(doc(db, 'households', householdId, 'budgets', categoryId))
  },
}
