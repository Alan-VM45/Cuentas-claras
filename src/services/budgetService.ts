import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Budget } from '../types'
import { DEMO_BUDGETS, isDemoMode, rejectDemoWrite } from './demoModeService'

export const budgetService = {
  async list(householdId: string): Promise<Budget[]> {
    if (isDemoMode()) return DEMO_BUDGETS.map((budget) => ({ ...budget }))
    const snapshot = await getDocs(collection(db, 'households', householdId, 'budgets'))
    return snapshot.docs.map((item) => ({
      categoryId: item.id,
      monthlyLimit: Number(item.data().monthlyLimit ?? 0),
    }))
  },

  async save(householdId: string, budget: Budget): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    await setDoc(doc(db, 'households', householdId, 'budgets', budget.categoryId), {
      monthlyLimit: budget.monthlyLimit,
    })
  },

  async remove(householdId: string, categoryId: string): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    await deleteDoc(doc(db, 'households', householdId, 'budgets', categoryId))
  },
}
