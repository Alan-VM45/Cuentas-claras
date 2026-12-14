import { initializeApp } from 'firebase-admin/app'
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import { setGlobalOptions } from 'firebase-functions/v2'
import { onDocumentCreated } from 'firebase-functions/v2/firestore'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { logger } from 'firebase-functions'

/**
 * Región donde se despliegan las funciones. Los triggers de Firestore tienen que
 * estar en una región compatible con la base: si tu Firestore está en
 * "southamerica-east1" (São Paulo) cambiá este valor a esa región.
 */
const REGION = 'us-central1'
const TIME_ZONE = 'America/Argentina/Buenos_Aires'
/** Días sin abrir la app antes del primer aviso de inactividad. */
const INACTIVITY_DAYS = 3
/** Cada cuántos días repetir el aviso de inactividad si sigue sin entrar. */
const INACTIVITY_REPEAT_DAYS = 7
/** Ventana para agrupar movimientos (evita 50 notificaciones al importar un Excel). */
const NEW_TRANSACTION_COOLDOWN_MS = 2 * 60 * 1000

setGlobalOptions({ region: REGION, maxInstances: 5 })
initializeApp()
const db = getFirestore()
const messaging = getMessaging()

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

interface Preferences {
  newTransactions: boolean
  dueReminders: boolean
  inactivity: boolean
  daysBefore: number
  lastActiveAt?: Timestamp
  lastInactivityNudgeAt?: Timestamp
}

interface Member {
  uid: string
  name: string
}

interface PushMessage {
  title: string
  body: string
  url: string
  tag?: string
}

const currency = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })
const money = (value: unknown) => (typeof value === 'number' ? currency.format(value) : '')

function todayKey(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function parseKey(key: string): number {
  const [year, month, day] = key.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

function toKey(time: number): string {
  return new Date(time).toISOString().slice(0, 10)
}

function addDays(key: string, days: number): string {
  return toKey(parseKey(key) + days * 86_400_000)
}

function daysBetween(from: string, to: string): number {
  return Math.round((parseKey(to) - parseKey(from)) / 86_400_000)
}

/** Fecha del día `dayOfMonth` en el mes de `monthKey` (AAAA-MM), ajustando meses cortos. */
function dateInMonth(monthKey: string, dayOfMonth: number): string {
  const [year, month] = monthKey.split('-').map(Number)
  const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${monthKey}-${String(Math.min(dayOfMonth, maxDay)).padStart(2, '0')}`
}

function nextMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number)
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`
}

/** Próxima fecha (hoy incluido) en que cae un día fijo del mes. */
function nextMonthlyDate(today: string, dayOfMonth: number): { date: string; monthKey: string } {
  const thisMonth = today.slice(0, 7)
  const candidate = dateInMonth(thisMonth, dayOfMonth)
  if (candidate >= today) return { date: candidate, monthKey: thisMonth }
  const next = nextMonthKey(thisMonth)
  return { date: dateInMonth(next, dayOfMonth), monthKey: next }
}

async function getPreferences(uid: string): Promise<Preferences> {
  const data = (await db.doc(`users/${uid}/notificationSettings/main`).get()).data() ?? {}
  return {
    newTransactions: data.newTransactions !== false,
    dueReminders: data.dueReminders !== false,
    inactivity: data.inactivity !== false,
    daysBefore: typeof data.daysBefore === 'number' ? data.daysBefore : 3,
    lastActiveAt: data.lastActiveAt instanceof Timestamp ? data.lastActiveAt : undefined,
    lastInactivityNudgeAt: data.lastInactivityNudgeAt instanceof Timestamp ? data.lastInactivityNudgeAt : undefined,
  }
}

async function getMembers(householdId: string): Promise<Member[]> {
  const snapshot = await db.collection(`households/${householdId}/members`).get()
  return snapshot.docs.map((item) => ({ uid: item.id, name: String(item.data().name ?? 'Alguien') }))
}

/** Envía la notificación a todos los dispositivos del usuario. Devuelve cuántos la recibieron. */
async function sendToUser(uid: string, message: PushMessage): Promise<number> {
  const tokensSnapshot = await db.collection(`users/${uid}/pushTokens`).get()
  const tokens = tokensSnapshot.docs.map((item) => item.id)
  if (tokens.length === 0) return 0

  // Mensaje "solo data": el service worker (src/sw.ts) arma la notificación.
  const response = await messaging.sendEachForMulticast({
    tokens,
    data: {
      title: message.title,
      body: message.body,
      url: message.url,
      tag: message.tag ?? '',
    },
    webpush: { headers: { Urgency: 'high', TTL: String(24 * 60 * 60) } },
  })

  // Borrar tokens de dispositivos que ya no existen (app desinstalada, permiso revocado…).
  const stale = response.responses
    .map((result, index) => ({ result, token: tokens[index] }))
    .filter(({ result }) => {
      const code = result.error?.code
      return code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token'
    })
  await Promise.all(stale.map(({ token }) => db.doc(`users/${uid}/pushTokens/${token}`).delete()))

  return response.successCount
}

// ---------------------------------------------------------------------------
// 1) Nuevo gasto o ingreso cargado por otro integrante del hogar
// ---------------------------------------------------------------------------

export const notifyNewTransaction = onDocumentCreated(
  'households/{householdId}/transactions/{transactionId}',
  async (event) => {
    const transaction = event.data?.data()
    if (!transaction) return
    const { householdId } = event.params

    // Las cuotas se generan automáticamente: no avisamos cada una.
    if (typeof transaction.installmentPlanId === 'string') return
    // Movimientos viejos (por ejemplo, una importación histórica) no merecen aviso.
    if (typeof transaction.date === 'string' && daysBetween(transaction.date, todayKey()) > 7) return

    const members = await getMembers(householdId)
    const author = members.find((member) => member.uid === transaction.createdBy)
    const recipients = members.filter((member) => member.uid !== transaction.createdBy)
    if (recipients.length === 0) return

    const categorySnapshot = typeof transaction.categoryId === 'string'
      ? await db.doc(`households/${householdId}/categories/${transaction.categoryId}`).get()
      : null
    const category = categorySnapshot?.exists ? String(categorySnapshot.data()?.name ?? '') : ''
    const isIncome = transaction.type === 'income'
    const note = typeof transaction.note === 'string' && transaction.note.trim() ? transaction.note.trim() : ''
    const detail = [category, note].filter(Boolean).join(' · ')

    const message: PushMessage = {
      title: `${isIncome ? '💰 Nuevo ingreso' : '💸 Nuevo gasto'}: ${money(transaction.amount)}`,
      body: `${author?.name ?? 'Alguien del hogar'} cargó ${isIncome ? 'un ingreso' : 'un gasto'}${detail ? ` en ${detail}` : ''}.`,
      url: '/gastos',
      tag: `tx-${event.params.transactionId}`,
    }

    await Promise.all(recipients.map(async (recipient) => {
      const preferences = await getPreferences(recipient.uid)
      if (!preferences.newTransactions) return

      // Antispam: como mucho un aviso de movimiento cada 2 minutos por persona.
      const stateRef = db.doc(`households/${householdId}/notificationState/${recipient.uid}`)
      const allowed = await db.runTransaction(async (tx) => {
        const state = await tx.get(stateRef)
        const last = state.get('lastTransactionPushAt') as Timestamp | undefined
        if (last && Date.now() - last.toMillis() < NEW_TRANSACTION_COOLDOWN_MS) return false
        tx.set(stateRef, { lastTransactionPushAt: FieldValue.serverTimestamp() }, { merge: true })
        return true
      })
      if (allowed) await sendToUser(recipient.uid, message)
    }))
  },
)

// ---------------------------------------------------------------------------
// 2) Vencimientos: todos los días a las 9:00 (hora Argentina)
// ---------------------------------------------------------------------------

type DueKind = 'reminder' | 'card' | 'recurring'

interface DueItem {
  kind: DueKind
  title: string
  date: string
  amount?: number
}

const urlByKind: Record<DueKind, string> = {
  reminder: '/recordatorios',
  card: '/tarjetas',
  recurring: '/recurrentes',
}

function whenLabel(days: number): string {
  if (days < 0) return 'Venció ayer'
  if (days === 0) return 'Vence hoy'
  if (days === 1) return 'Vence mañana'
  return `Vence en ${days} días`
}

async function collectDueItems(householdId: string, today: string, horizon: number): Promise<DueItem[]> {
  const base = `households/${householdId}`
  const lastDay = addDays(today, horizon)
  const yesterday = addDays(today, -1)
  const [reminders, cards, recurring] = await Promise.all([
    db.collection(`${base}/reminders`).where('done', '==', false).get(),
    db.collection(`${base}/accounts`).where('type', '==', 'card').get(),
    db.collection(`${base}/recurring`).get(),
  ])

  const items: DueItem[] = []

  for (const doc of reminders.docs) {
    const data = doc.data()
    const date = String(data.date ?? '')
    if (date >= yesterday && date <= lastDay) {
      items.push({ kind: 'reminder', title: String(data.title ?? 'Recordatorio'), date, amount: data.amount })
    }
  }

  for (const doc of cards.docs) {
    const data = doc.data()
    if (data.archived === true || typeof data.dueDay !== 'number') continue
    const { date } = nextMonthlyDate(today, data.dueDay)
    if (date <= lastDay) items.push({ kind: 'card', title: `Tarjeta ${String(data.name ?? '')}`.trim(), date })
  }

  for (const doc of recurring.docs) {
    const data = doc.data()
    if (typeof data.dayOfMonth !== 'number' || data.type === 'income') continue
    const { date, monthKey } = nextMonthlyDate(today, data.dayOfMonth)
    if (date > lastDay) continue
    // Si ya se registró este mes, no hace falta recordarlo.
    const registered = await db.doc(`${base}/transactions/recurring-${doc.id}-${monthKey}`).get()
    if (registered.exists) continue
    items.push({ kind: 'recurring', title: String(data.note || 'Gasto fijo'), date, amount: data.amount })
  }

  return items.sort((a, b) => a.date.localeCompare(b.date))
}

export const dailyDueReminders = onSchedule(
  { schedule: '0 9 * * *', timeZone: TIME_ZONE },
  async () => {
    const today = todayKey()
    const households = await db.collection('households').get()
    let sent = 0

    for (const household of households.docs) {
      const members = await getMembers(household.id)
      const withPreferences = await Promise.all(members.map(async (member) => ({
        member,
        preferences: await getPreferences(member.uid),
      })))
      const interested = withPreferences.filter(({ preferences }) => preferences.dueReminders)
      if (interested.length === 0) continue

      const horizon = Math.max(1, ...interested.map(({ preferences }) => preferences.daysBefore))
      const items = await collectDueItems(household.id, today, horizon)
      if (items.length === 0) continue

      for (const { member, preferences } of interested) {
        const relevant = items.filter((item) => {
          const days = daysBetween(today, item.date)
          if (days < 0) return item.kind === 'reminder' // recordatorios vencidos ayer y sin marcar
          return days === 0 || days === 1 || days === preferences.daysBefore
        })
        if (relevant.length === 0) continue

        let message: PushMessage
        if (relevant.length === 1) {
          const [item] = relevant
          message = {
            title: `🔔 ${whenLabel(daysBetween(today, item.date))}: ${item.title}`,
            body: item.amount ? `Monto: ${money(item.amount)}. Tocá para verlo.` : 'Tocá para ver el detalle.',
            url: urlByKind[item.kind],
            tag: `due-${today}`,
          }
        } else {
          const lines = relevant.slice(0, 4).map((item) => {
            const days = daysBetween(today, item.date)
            const when = days < 0 ? 'Ayer' : days === 0 ? 'Hoy' : days === 1 ? 'Mañana' : `En ${days} días`
            return `${when}: ${item.title}${item.amount ? ` (${money(item.amount)})` : ''}`
          })
          if (relevant.length > 4) lines.push(`y ${relevant.length - 4} más`)
          message = {
            title: `🔔 Tenés ${relevant.length} vencimientos próximos`,
            body: lines.join(' · '),
            url: '/recordatorios',
            tag: `due-${today}`,
          }
        }
        sent += await sendToUser(member.uid, message)
      }
    }
    logger.info('Vencimientos notificados', { today, sent })
  },
)

// ---------------------------------------------------------------------------
// 3) Inactividad: todos los días a las 20:30 (hora Argentina)
// ---------------------------------------------------------------------------

export const inactivityNudge = onSchedule(
  { schedule: '30 20 * * *', timeZone: TIME_ZONE },
  async () => {
    const now = Date.now()
    const day = 86_400_000
    const households = await db.collection('households').get()
    const seen = new Set<string>()
    let sent = 0

    for (const household of households.docs) {
      for (const member of await getMembers(household.id)) {
        if (seen.has(member.uid)) continue
        seen.add(member.uid)

        const preferences = await getPreferences(member.uid)
        if (!preferences.inactivity || !preferences.lastActiveAt) continue
        const lastActive = preferences.lastActiveAt.toMillis()
        const inactiveDays = Math.floor((now - lastActive) / day)
        if (inactiveDays < INACTIVITY_DAYS) continue

        // Primer aviso desde la última vez que entró, o repetir cada INACTIVITY_REPEAT_DAYS.
        const lastNudge = preferences.lastInactivityNudgeAt?.toMillis()
        if (lastNudge && lastNudge > lastActive && now - lastNudge < INACTIVITY_REPEAT_DAYS * day) continue

        const delivered = await sendToUser(member.uid, {
          title: '📝 ¿Anotaste tus gastos?',
          body: `Hace ${inactiveDays} días que no entrás a Cuentas Claras. Cargá lo pendiente para que las cuentas den.`,
          url: '/gastos',
          tag: 'inactivity',
        })
        if (delivered > 0) {
          sent += delivered
          await db.doc(`users/${member.uid}/notificationSettings/main`).set(
            { lastInactivityNudgeAt: FieldValue.serverTimestamp() },
            { merge: true },
          )
        }
      }
    }
    logger.info('Avisos de inactividad enviados', { sent })
  },
)
