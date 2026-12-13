import { addDoc, collection, doc, getDoc, getDocs, writeBatch } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { InstallmentPlan } from '../types'
import { DEMO_INSTALLMENT_PLANS, isDemoMode, rejectDemoWrite } from './demoModeService'

export type InstallmentPlanInput = Omit<InstallmentPlan, 'id'>

export const installmentPlanService = {
  async list(householdId: string): Promise<InstallmentPlan[]> {
    if (isDemoMode()) return DEMO_INSTALLMENT_PLANS.map((plan) => ({ ...plan }))
    const snapshot = await getDocs(collection(db, 'households', householdId, 'installmentPlans'))
    return snapshot.docs.map((item) => ({
      id: item.id,
      accountId: String(item.data().accountId ?? ''),
      description: String(item.data().description ?? ''),
      totalAmount: Number(item.data().totalAmount ?? 0),
      installments: Number(item.data().installments ?? 0),
      startMonth: String(item.data().startMonth ?? ''),
      categoryId: String(item.data().categoryId ?? ''),
    }))
  },

  async create(householdId: string, input: InstallmentPlanInput): Promise<string> {
    if (isDemoMode()) rejectDemoWrite()
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.startMonth)) {
      throw new Error('El mes de inicio debe tener formato AAAA-MM.')
    }
    if (input.totalAmount <= 0 || !Number.isFinite(input.totalAmount)) {
      throw new Error('El monto total debe ser mayor a cero.')
    }
    if (!Number.isInteger(input.installments) || input.installments < 1 || input.installments > 48) {
      throw new Error('La cantidad de cuotas debe estar entre 1 y 48.')
    }
    const planRef = await addDoc(collection(db, 'households', householdId, 'installmentPlans'), input)
    return planRef.id
  },

  async materializeDueCharges(
    householdId: string,
    plans: InstallmentPlan[],
    createdBy: string,
  ): Promise<number> {
    if (isDemoMode()) return 0
    const today = new Date()
    const currentIndex = today.getFullYear() * 12 + today.getMonth()
    let createdCount = 0

    for (const plan of plans) {
      const [startYear, startMonth] = plan.startMonth.split('-').map(Number)
      const startIndex = startYear * 12 + startMonth - 1
      const lastIndex = Math.min(plan.installments - 1, currentIndex - startIndex)
      if (lastIndex < 0) continue

      const amountPerInstallment = Math.round((plan.totalAmount / plan.installments) * 100) / 100
      const batch = writeBatch(db)
      let batchCount = 0
      for (let installmentIndex = 0; installmentIndex <= lastIndex; installmentIndex += 1) {
        const monthIndex = startIndex + installmentIndex
        const year = Math.floor(monthIndex / 12)
        const month = monthIndex % 12 + 1
        const monthKey = `${year}-${String(month).padStart(2, '0')}`
        const transactionId = `installment-${plan.id}-${monthKey}`
        const transactionRef = doc(db, 'households', householdId, 'transactions', transactionId)
        const existing = await getDoc(transactionRef)
        if (existing.exists()) continue

        const installmentAmount = installmentIndex === plan.installments - 1
          ? Math.round((plan.totalAmount - amountPerInstallment * (plan.installments - 1)) * 100) / 100
          : amountPerInstallment
        batch.set(transactionRef, {
          accountId: plan.accountId,
          categoryId: plan.categoryId,
          amount: installmentAmount,
          type: 'expense',
          date: `${monthKey}-01`,
          note: `${plan.description} (${installmentIndex + 1}/${plan.installments})`,
          createdBy,
          paidBy: createdBy,
          shared: true,
          receipts: [],
          installmentPlanId: plan.id,
        })
        batchCount += 1
      }
      if (batchCount > 0) {
        await batch.commit()
        createdCount += batchCount
      }
    }
    return createdCount
  },
}
