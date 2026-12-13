import { collection, doc, getDocs, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Category } from '../types'
import { DEMO_CATEGORIES, isDemoMode, rejectDemoWrite } from './demoModeService'

const defaults: Omit<Category, 'id'>[] = [
  { name: 'Alimentos', color: '#14b8a6' },
  { name: 'Hogar', color: '#f59e0b' },
  { name: 'Transporte', color: '#3b82f6' },
  { name: 'Salud', color: '#ef4444' },
  { name: 'Servicios', color: '#8b5cf6' },
  { name: 'Entretenimiento', color: '#ec4899' },
  { name: 'Educación', color: '#06b6d4' },
  { name: 'Otros', color: '#64748b' },
  { name: 'Sueldo', color: '#16a34a' },
  { name: 'Otros ingresos', color: '#84cc16' },
]

export const categoryService = {
  async list(householdId: string): Promise<Category[]> {
    if (isDemoMode()) return DEMO_CATEGORIES.map((category) => ({ ...category }))
    const categoriesRef = collection(db, 'households', householdId, 'categories')
    let snapshot = await getDocs(categoriesRef)
    if (snapshot.empty) {
      await Promise.all(
        defaults.map((category) => {
          const id = category.name.toLowerCase().replaceAll(' ', '-')
          return setDoc(doc(categoriesRef, id), category)
        }),
      )
      snapshot = await getDocs(categoriesRef)
    }
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as Category)
  },

  async create(householdId: string, input: Omit<Category, 'id'>): Promise<string> {
    if (isDemoMode()) rejectDemoWrite()
    const categoryRef = doc(collection(db, 'households', householdId, 'categories'))
    await setDoc(categoryRef, input)
    return categoryRef.id
  },

  async update(householdId: string, categoryId: string, input: Omit<Category, 'id'>): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    await updateDoc(doc(db, 'households', householdId, 'categories', categoryId), input)
  },
}
