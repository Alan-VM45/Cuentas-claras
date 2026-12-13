import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Transaction } from '../types'

export const transactionService = {
  async listForAccount(householdId: string, accountId: string): Promise<Transaction[]> {
    const transactionsQuery = query(
      collection(db, 'households', householdId, 'transactions'),
      where('accountId', '==', accountId),
    )
    const snapshot = await getDocs(transactionsQuery)
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as Transaction)
  },
}
