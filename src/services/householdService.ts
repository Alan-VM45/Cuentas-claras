import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { AppUser, Household, HouseholdMember, MemberRole } from '../types'
import {
  DEMO_HOUSEHOLD,
  DEMO_HOUSEHOLD_ID,
  DEMO_MEMBERS,
  DEMO_USER,
  isDemoMode,
  rejectDemoWrite,
} from './demoModeService'

function randomInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('')
}

export const householdService = {
  async createHouseholdForUser(
    user: Pick<AppUser, 'uid' | 'name' | 'email'>,
    householdName: string,
  ): Promise<AppUser> {
    if (isDemoMode()) rejectDemoWrite()
    const householdRef = doc(collection(db, 'households'))
    const batch = writeBatch(db)
    batch.set(householdRef, { name: householdName, ownerId: user.uid })
    batch.set(doc(db, 'households', householdRef.id, 'members', user.uid), {
      name: user.name,
      role: 'owner' satisfies MemberRole,
    })
    const profile: AppUser = { ...user, householdId: householdRef.id }
    batch.set(doc(db, 'users', user.uid), profile)
    await batch.commit()
    return profile
  },

  async joinHouseholdWithCode(
    user: Pick<AppUser, 'uid' | 'name' | 'email'>,
    rawCode: string,
  ): Promise<AppUser> {
    if (isDemoMode()) rejectDemoWrite()
    const code = rawCode.trim().toUpperCase()
    if (!/^[A-Z0-9]{8}$/.test(code)) {
      throw new Error('El código debe tener 8 letras o números.')
    }

    const inviteSnapshot = await getDoc(doc(db, 'invites', code))
    if (!inviteSnapshot.exists()) {
      throw new Error('El código de invitación no existe o ya no es válido.')
    }

    const householdId = inviteSnapshot.data().householdId as string
    const profile: AppUser = { ...user, householdId }
    const batch = writeBatch(db)
    batch.set(doc(db, 'households', householdId, 'members', user.uid), {
      name: user.name,
      role: 'member' satisfies MemberRole,
      code,
    })
    batch.set(doc(db, 'users', user.uid), profile)
    await batch.commit()
    return profile
  },

  async getProfile(uid: string): Promise<AppUser | null> {
    if (isDemoMode()) return uid === DEMO_USER.uid ? DEMO_USER : null
    const snapshot = await getDoc(doc(db, 'users', uid))
    if (!snapshot.exists()) return null
    return { uid, ...snapshot.data() } as AppUser
  },

  async getHousehold(householdId: string): Promise<Household> {
    if (isDemoMode()) {
      if (householdId === DEMO_HOUSEHOLD_ID) return { ...DEMO_HOUSEHOLD }
      throw new Error('No se encontró el hogar de ejemplo.')
    }
    const snapshot = await getDoc(doc(db, 'households', householdId))
    if (!snapshot.exists()) throw new Error('No se encontró el hogar asociado a tu usuario.')
    return { id: snapshot.id, ...snapshot.data() } as Household
  },

  async getMembers(householdId: string): Promise<HouseholdMember[]> {
    if (isDemoMode()) {
      return householdId === DEMO_HOUSEHOLD_ID ? DEMO_MEMBERS.map((member) => ({ ...member })) : []
    }
    const snapshot = await getDocs(collection(db, 'households', householdId, 'members'))
    return snapshot.docs.map((member) => ({
      uid: member.id,
      ...member.data(),
    })) as HouseholdMember[]
  },

  async createInvite(householdId: string, uid: string): Promise<string> {
    if (isDemoMode()) rejectDemoWrite()
    const memberSnapshot = await getDoc(doc(db, 'households', householdId, 'members', uid))
    if (!memberSnapshot.exists() || memberSnapshot.data().role !== 'owner') {
      throw new Error('Solo la persona propietaria del hogar puede crear invitaciones.')
    }

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const code = randomInviteCode()
      const inviteRef = doc(db, 'invites', code)
      const existing = await getDoc(inviteRef)
      if (!existing.exists()) {
        await setDoc(inviteRef, { householdId })
        return code
      }
    }
    throw new Error('No se pudo generar un código único. Intentá nuevamente.')
  },
}
