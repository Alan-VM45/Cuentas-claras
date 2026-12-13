import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  runTransaction,
  updateDoc,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Goal, GoalContribution } from '../types'
import { DEMO_GOAL_CONTRIBUTIONS, DEMO_GOALS, isDemoMode, rejectDemoWrite } from './demoModeService'

export type GoalInput = Omit<Goal, 'id'>

export const goalService = {
  async list(householdId: string): Promise<Goal[]> {
    if (isDemoMode()) return DEMO_GOALS.map((goal) => ({ ...goal }))
    const snapshot = await getDocs(collection(db, 'households', householdId, 'goals'))
    return snapshot.docs.map((item) => ({
      id: item.id,
      name: String(item.data().name ?? ''),
      targetAmount: Number(item.data().targetAmount ?? 0),
      savedAmount: Number(item.data().savedAmount ?? 0),
      ...(typeof item.data().deadline === 'string' ? { deadline: item.data().deadline } : {}),
    }))
  },

  async save(householdId: string, input: GoalInput, id?: string): Promise<string> {
    if (isDemoMode()) rejectDemoWrite()
    if (id) {
      await updateDoc(doc(db, 'households', householdId, 'goals', id), input)
      return id
    }
    const goalRef = await addDoc(collection(db, 'households', householdId, 'goals'), input)
    return goalRef.id
  },

  async remove(householdId: string, goalId: string): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    await deleteDoc(doc(db, 'households', householdId, 'goals', goalId))
  },

  async listContributions(householdId: string, goalId: string): Promise<GoalContribution[]> {
    if (isDemoMode()) return DEMO_GOAL_CONTRIBUTIONS.map((item) => ({ ...item, id: `${item.id}-${goalId}` }))
    const snapshot = await getDocs(collection(db, 'households', householdId, 'goals', goalId, 'contributions'))
    return snapshot.docs.map((item) => ({
      id: item.id,
      amount: Number(item.data().amount ?? 0),
      date: String(item.data().date ?? ''),
      contributedBy: String(item.data().contributedBy ?? ''),
    }))
  },

  async contribute(
    householdId: string,
    goalId: string,
    contribution: Omit<GoalContribution, 'id'>,
  ): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    const goalRef = doc(db, 'households', householdId, 'goals', goalId)
    const contributionRef = doc(collection(db, 'households', householdId, 'goals', goalId, 'contributions'))
    await runTransaction(db, async (transaction) => {
      const goalSnapshot = await transaction.get(goalRef)
      if (!goalSnapshot.exists()) throw new Error('No se encontró la meta.')
      const currentSaved = Number(goalSnapshot.data().savedAmount ?? 0)
      transaction.update(goalRef, { savedAmount: currentSaved + contribution.amount })
      transaction.set(contributionRef, contribution)
    })
  },
}
