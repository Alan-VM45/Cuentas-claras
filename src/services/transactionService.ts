import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Receipt, Transaction } from '../types'
import { DEMO_TRANSACTIONS, isDemoMode, rejectDemoWrite } from './demoModeService'

export type TransactionInput = Omit<Transaction, 'id'>

function mapReceipt(value: unknown): Receipt | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const data = value as Record<string, unknown>
  if (
    typeof data.url !== 'string'
    || !data.url.startsWith('https://')
    || typeof data.publicId !== 'string'
    || typeof data.name !== 'string'
    || (data.type !== 'image' && data.type !== 'pdf')
  ) return null

  return { url: data.url, publicId: data.publicId, name: data.name, type: data.type }
}

function mapTransaction(id: string, data: Record<string, unknown>): Transaction {
  return {
    id,
    accountId: String(data.accountId ?? ''),
    categoryId: String(data.categoryId ?? ''),
    amount: Number(data.amount ?? 0),
    type: data.type === 'income' ? 'income' : 'expense',
    date: String(data.date ?? ''),
    note: typeof data.note === 'string' ? data.note : '',
    createdBy: String(data.createdBy ?? ''),
    paidBy: typeof data.paidBy === 'string' ? data.paidBy : String(data.createdBy ?? ''),
    shared: data.shared === true,
    receipts: Array.isArray(data.receipts)
      ? data.receipts.map(mapReceipt).filter((receipt): receipt is Receipt => receipt !== null)
      : [],
    ...(typeof data.installmentPlanId === 'string' ? { installmentPlanId: data.installmentPlanId } : {}),
    ...(typeof data.recurringId === 'string' ? { recurringId: data.recurringId } : {}),
  }
}

export const transactionService = {
  async list(householdId: string): Promise<Transaction[]> {
    if (isDemoMode()) return DEMO_TRANSACTIONS.map((transaction) => ({ ...transaction, receipts: [...transaction.receipts] }))
    const snapshot = await getDocs(collection(db, 'households', householdId, 'transactions'))
    return snapshot.docs
      .map((item) => mapTransaction(item.id, item.data()))
      .sort((a, b) => b.date.localeCompare(a.date))
  },

  async listForAccount(householdId: string, accountId: string): Promise<Transaction[]> {
    if (isDemoMode()) return DEMO_TRANSACTIONS.filter((transaction) => transaction.accountId === accountId)
    const transactionsQuery = query(
      collection(db, 'households', householdId, 'transactions'),
      where('accountId', '==', accountId),
    )
    const snapshot = await getDocs(transactionsQuery)
    return snapshot.docs.map((item) => mapTransaction(item.id, item.data()))
  },

  async create(householdId: string, input: TransactionInput): Promise<string> {
    if (isDemoMode()) rejectDemoWrite()
    // `createdAt` lo usa el notificador (notifier/) para avisar a los demás integrantes.
    const transactionRef = await addDoc(
      collection(db, 'households', householdId, 'transactions'),
      { ...input, createdAt: serverTimestamp() },
    )
    return transactionRef.id
  },

  async update(householdId: string, transactionId: string, input: TransactionInput): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    await setDoc(doc(db, 'households', householdId, 'transactions', transactionId), input)
  },

  async remove(householdId: string, transactionId: string): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    await deleteDoc(doc(db, 'households', householdId, 'transactions', transactionId))
  },
}
