import { addDoc, collection, deleteDoc, doc, getDocs, updateDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Reminder } from '../types'
import { DEMO_REMINDERS, isDemoMode, rejectDemoWrite } from './demoModeService'

export type ReminderInput = Omit<Reminder, 'id'>

export const reminderService = {
  async list(householdId: string): Promise<Reminder[]> {
    if (isDemoMode()) return DEMO_REMINDERS.map((reminder) => ({ ...reminder }))
    const snapshot = await getDocs(collection(db, 'households', householdId, 'reminders'))
    return snapshot.docs
      .map((item) => ({
        id: item.id,
        title: String(item.data().title ?? ''),
        date: String(item.data().date ?? ''),
        type: item.data().type === 'card_due' || item.data().type === 'bill' ? item.data().type : 'other',
        done: item.data().done === true,
        ...(typeof item.data().amount === 'number' ? { amount: item.data().amount } : {}),
      }))
      .sort((a, b) => a.date.localeCompare(b.date))
  },

  async create(householdId: string, input: ReminderInput): Promise<string> {
    if (isDemoMode()) rejectDemoWrite()
    const ref = await addDoc(collection(db, 'households', householdId, 'reminders'), input)
    return ref.id
  },

  async setDone(householdId: string, reminderId: string, done: boolean): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    await updateDoc(doc(db, 'households', householdId, 'reminders', reminderId), { done })
  },

  async remove(householdId: string, reminderId: string): Promise<void> {
    if (isDemoMode()) rejectDemoWrite()
    await deleteDoc(doc(db, 'households', householdId, 'reminders', reminderId))
  },

  downloadCalendar(reminders: Reminder[]): void {
    const escapeText = (value: string) => value.replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\n/g, '\\n')
    const events = reminders.filter((reminder) => !reminder.done).map((reminder) => {
      const date = reminder.date.replaceAll('-', '')
      const description = reminder.amount === undefined ? reminder.type : `${reminder.type} · ${reminder.amount}`
      return [
        'BEGIN:VEVENT',
        `UID:${reminder.id}@cuentas-claras`,
        `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
        `DTSTART;VALUE=DATE:${date}`,
        `SUMMARY:${escapeText(reminder.title)}`,
        `DESCRIPTION:${escapeText(description)}`,
        'END:VEVENT',
      ].join('\r\n')
    })
    const content = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cuentas Claras//ES', ...events, 'END:VCALENDAR'].join('\r\n')
    const file = new Blob([content], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(file)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'cuentas-claras-recordatorios.ics'
    anchor.click()
    URL.revokeObjectURL(url)
  },
}
