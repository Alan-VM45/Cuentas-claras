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

export type GoalInput = Omit<Goal, 'id'>

export const goalService = {
  async list(householdId: string): Promise<Goal[]> {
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
    if (id) {
      await updateDoc(doc(db, 'households', householdId, 'goals', id), input)
      return id
    }
    const goalRef = await addDoc(collection(db, 'households', householdId, 'goals'), input)
    return goalRef.id
  },

  async remove(householdId: string, goalId: string): Promise<void> {
    await deleteDoc(doc(db, 'households', householdId, 'goals', goalId))
  },

  async listContributions(householdId: string, goalId: string): Promise<GoalContribution[]> {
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
