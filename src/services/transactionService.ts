import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Transaction } from '../types'

export type TransactionInput = Omit<Transaction, 'id'>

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
    receipts: Array.isArray(data.receipts) ? (data.receipts as Transaction['receipts']) : [],
    ...(typeof data.installmentPlanId === 'string' ? { installmentPlanId: data.installmentPlanId } : {}),
    ...(typeof data.recurringId === 'string' ? { recurringId: data.recurringId } : {}),
  }
}

export const transactionService = {
  async list(householdId: string): Promise<Transaction[]> {
    const snapshot = await getDocs(collection(db, 'households', householdId, 'transactions'))
    return snapshot.docs
      .map((item) => mapTransaction(item.id, item.data()))
      .sort((a, b) => b.date.localeCompare(a.date))
  },

  async listForAccount(householdId: string, accountId: string): Promise<Transaction[]> {
    const transactionsQuery = query(
      collection(db, 'households', householdId, 'transactions'),
      where('accountId', '==', accountId),
    )
    const snapshot = await getDocs(transactionsQuery)
    return snapshot.docs.map((item) => mapTransaction(item.id, item.data()))
  },

  async create(householdId: string, input: TransactionInput): Promise<string> {
    const transactionRef = await addDoc(
      collection(db, 'households', householdId, 'transactions'),
      input,
    )
    return transactionRef.id
  },

  async update(householdId: string, transactionId: string, input: TransactionInput): Promise<void> {
    await setDoc(doc(db, 'households', householdId, 'transactions', transactionId), input)
  },

  async remove(householdId: string, transactionId: string): Promise<void> {
    await deleteDoc(doc(db, 'households', householdId, 'transactions', transactionId))
  },
}
