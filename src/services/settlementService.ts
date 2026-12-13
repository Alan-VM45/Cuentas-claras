import { addDoc, collection, getDocs } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Settlement } from '../types'
import { DEMO_SETTLEMENTS, isDemoMode, rejectDemoWrite } from './demoModeService'

export type SettlementInput = Omit<Settlement, 'id'>

export const settlementService = {
  async list(householdId: string): Promise<Settlement[]> {
    if (isDemoMode()) return DEMO_SETTLEMENTS.map((item) => ({ ...item }))
    const snapshot = await getDocs(collection(db, 'households', householdId, 'settlements'))
    return snapshot.docs.map((item) => ({
      id: item.id,
      fromUid: String(item.data().fromUid ?? ''),
      toUid: String(item.data().toUid ?? ''),
      amount: Number(item.data().amount ?? 0),
      date: String(item.data().date ?? ''),
      ...(typeof item.data().note === 'string' ? { note: item.data().note } : {}),
    }))
  },

  async create(householdId: string, input: SettlementInput): Promise<string> {
    if (isDemoMode()) rejectDemoWrite()
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new Error('El monto a saldar debe ser mayor a cero.')
    }
    if (input.fromUid === input.toUid) {
      throw new Error('No se puede saldar una deuda con la misma persona.')
    }
    const ref = await addDoc(collection(db, 'households', householdId, 'settlements'), input)
    return ref.id
  },
}
