import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type Unsubscribe,
} from 'firebase/auth'
import { auth } from '../lib/firebase'
import type { AppUser } from '../types'
import { householdService } from './householdService'
import { DEMO_USER, isDemoMode, rejectDemoWrite } from './demoModeService'

export interface RegistrationInput {
  name: string
  email: string
  password: string
  householdName?: string
  inviteCode?: string
}

export const authService = {
  subscribe(
    onUser: (user: AppUser | null) => void,
    onError: (error: Error) => void,
  ): Unsubscribe {
    if (isDemoMode()) {
      onUser(DEMO_USER)
      return () => undefined
    }
    let latestEvent = 0
    return onAuthStateChanged(
      auth,
      (firebaseUser) => {
        const eventId = ++latestEvent
        if (!firebaseUser) {
          onUser(null)
          return
        }
        void householdService
          .getProfile(firebaseUser.uid)
          .then((profile) => {
            if (eventId !== latestEvent) return
            if (!profile) throw new Error('Tu perfil no está completo. Contactá al soporte.')
            onUser(profile)
          })
          .catch((error: unknown) => {
            if (eventId === latestEvent) {
              onError(error instanceof Error ? error : new Error('No se pudo cargar tu perfil.'))
            }
          })
      },
      (error) => onError(error),
    )
  },

  async register(input: RegistrationInput): Promise<AppUser> {
    if (isDemoMode()) rejectDemoWrite()
    const name = input.name.trim()
    if (!name) throw new Error('Ingresá tu nombre.')
    const credential = await createUserWithEmailAndPassword(auth, input.email.trim(), input.password)
    try {
      await updateProfile(credential.user, { displayName: name })
      const identity = {
        uid: credential.user.uid,
        name,
        email: credential.user.email ?? input.email.trim(),
      }
      if (input.inviteCode?.trim()) {
        return await householdService.joinHouseholdWithCode(identity, input.inviteCode)
      }
      const householdName = input.householdName?.trim()
      if (!householdName) throw new Error('Ingresá un nombre para tu hogar.')
      return await householdService.createHouseholdForUser(identity, householdName)
    } catch (error) {
      try {
        await deleteUser(credential.user)
      } catch (cleanupError) {
        await signOut(auth)
        const cause = error instanceof Error ? error.message : 'Error desconocido'
        const cleanup = cleanupError instanceof Error ? cleanupError.message : 'Error desconocido'
        throw new Error(
          `No se pudo completar el hogar (${cause}) y tampoco limpiar la cuenta incompleta (${cleanup}).`,
        )
      }
      throw error
    }
  },

  async signIn(email: string, password: string): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    await signInWithEmailAndPassword(auth, email.trim(), password)
  },

  async signOut(): Promise<void> {
    await signOut(auth)
  },

  async sendPasswordReset(email: string): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    await sendPasswordResetEmail(auth, email.trim())
  },

  getProfile(uid: string): Promise<AppUser | null> {
    return householdService.getProfile(uid)
  },
}
