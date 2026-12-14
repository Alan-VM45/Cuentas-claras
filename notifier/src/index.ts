/**
 * Envío de notificaciones push sin Cloud Functions (plan Spark, gratis).
 *
 * GitHub Actions corre este script cada ~15 minutos (.github/workflows/notificaciones.yml).
 * En cada pasada:
 *   1. Resumen de movimientos nuevos cargados por otros integrantes del hogar.
 *   2. Vencimientos: una vez por día, en la primera pasada desde las 9:00 (hora Argentina).
 *   3. Inactividad: una vez por día, en la primera pasada desde las 20:30.
 *
 * Credenciales: variable de entorno FIREBASE_SERVICE_ACCOUNT con el JSON de la cuenta de servicio.
 * Para pruebas, NOTIFIER_FORCE=due|inactivity|all fuerza los avisos diarios sin esperar el horario.
 */
import { cert, initializeApp } from 'firebase-admin/app'
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'

const TIME_ZONE = 'America/Argentina/Buenos_Aires'
/** Desde qué hora (minutos desde medianoche) se mandan los vencimientos del día. */
const DUE_FROM_MINUTES = 9 * 60
/** Desde qué hora se manda el aviso de inactividad. */
const INACTIVITY_FROM_MINUTES = 20 * 60 + 30
/** Después de esta hora no se mandan avisos diarios atrasados (si GitHub demoró las pasadas). */
const DAILY_UNTIL_MINUTES = 22 * 60 + 30
/** Días sin abrir la app antes del primer aviso de inactividad. */
const INACTIVITY_DAYS = 3
/** Cada cuántos días repetir el aviso de inactividad si sigue sin entrar. */
const INACTIVITY_REPEAT_DAYS = 7
/** Margen para no perder movimientos que se están guardando justo en este momento. */
const SAFETY_LAG_MS = 60 * 1000
/** Si el workflow estuvo pausado mucho tiempo, no resumir más de un día hacia atrás. */
const MAX_LOOKBACK_MS = 24 * 60 * 60 * 1000
const DAY_MS = 86_400_000

const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT
if (!serviceAccount) {
  console.error('Falta la variable FIREBASE_SERVICE_ACCOUNT (JSON de la cuenta de servicio de Firebase).')
  process.exit(1)
}
initializeApp({ credential: cert(JSON.parse(serviceAccount)) })
const db = getFirestore()
const messaging = getMessaging()
const force = process.env.NOTIFIER_FORCE ?? ''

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

/** Fecha (AAAA-MM-DD) y minutos desde medianoche en hora Argentina. */
function localNow(): { today: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date()).map((part) => [part.type, part.value]),
  )
  return {
    today: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  }
}

function parseKey(key: string): number {
  const [year, month, day] = key.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

function toKey(time: number): string {
  return new Date(time).toISOString().slice(0, 10)
}

function addDays(key: string, days: number): string {
  return toKey(parseKey(key) + days * DAY_MS)
}

function daysBetween(from: string, to: string): number {
  return Math.round((parseKey(to) - parseKey(from)) / DAY_MS)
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

const preferencesCache = new Map<string, Promise<Preferences>>()

function getPreferences(uid: string): Promise<Preferences> {
  let cached = preferencesCache.get(uid)
  if (!cached) {
    cached = db.doc(`users/${uid}/notificationSettings/main`).get().then((snapshot) => {
      const data = snapshot.data() ?? {}
      return {
        newTransactions: data.newTransactions !== false,
        dueReminders: data.dueReminders !== false,
        inactivity: data.inactivity !== false,
        daysBefore: typeof data.daysBefore === 'number' ? data.daysBefore : 3,
        lastActiveAt: data.lastActiveAt instanceof Timestamp ? data.lastActiveAt : undefined,
        lastInactivityNudgeAt: data.lastInactivityNudgeAt instanceof Timestamp ? data.lastInactivityNudgeAt : undefined,
      }
    })
    preferencesCache.set(uid, cached)
  }
  return cached
}

const membersCache = new Map<string, Promise<Member[]>>()

function getMembers(householdId: string): Promise<Member[]> {
  let cached = membersCache.get(householdId)
  if (!cached) {
    cached = db.collection(`households/${householdId}/members`).get().then((snapshot) =>
      snapshot.docs.map((item) => ({ uid: item.id, name: String(item.data().name ?? 'Alguien') })))
    membersCache.set(householdId, cached)
  }
  return cached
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
// 1) Resumen de movimientos nuevos cargados por otros integrantes
// ---------------------------------------------------------------------------

interface NewTransaction {
  id: string
  type: string
  amount: unknown
  note: string
  categoryId: string
  createdBy: string
}

async function notifyNewTransactions(householdId: string, since: Timestamp, until: Timestamp): Promise<number> {
  // Solo los movimientos cargados a mano tienen `createdAt` (ver transactionService.create):
  // las cuotas automáticas, los gastos fijos y las importaciones no generan aviso.
  const snapshot = await db.collection(`households/${householdId}/transactions`)
    .where('createdAt', '>', since)
    .where('createdAt', '<=', until)
    .orderBy('createdAt')
    .get()
  const transactions: NewTransaction[] = snapshot.docs
    .map((item) => {
      const data = item.data()
      return {
        id: item.id,
        type: String(data.type ?? ''),
        amount: data.amount,
        note: typeof data.note === 'string' ? data.note.trim() : '',
        categoryId: typeof data.categoryId === 'string' ? data.categoryId : '',
        createdBy: String(data.createdBy ?? ''),
        installment: typeof data.installmentPlanId === 'string',
      }
    })
    .filter((item) => !item.installment)
  if (transactions.length === 0) return 0

  const members = await getMembers(householdId)
  const nameOf = (uid: string) => members.find((member) => member.uid === uid)?.name ?? 'Alguien del hogar'

  const categoryIds = [...new Set(transactions.map((item) => item.categoryId).filter(Boolean))]
  const categorySnapshots = categoryIds.length > 0
    ? await db.getAll(...categoryIds.map((id) => db.doc(`households/${householdId}/categories/${id}`)))
    : []
  const categoryNames = new Map(categorySnapshots.map((item) => [item.id, String(item.data()?.name ?? '')]))

  let sent = 0
  for (const recipient of members) {
    const items = transactions.filter((item) => item.createdBy !== recipient.uid)
    if (items.length === 0) continue
    const preferences = await getPreferences(recipient.uid)
    if (!preferences.newTransactions) continue

    let message: PushMessage
    if (items.length === 1) {
      const [item] = items
      const isIncome = item.type === 'income'
      const detail = [categoryNames.get(item.categoryId), item.note].filter(Boolean).join(' · ')
      message = {
        title: `${isIncome ? '💰 Nuevo ingreso' : '💸 Nuevo gasto'}: ${money(item.amount)}`,
        body: `${nameOf(item.createdBy)} cargó ${isIncome ? 'un ingreso' : 'un gasto'}${detail ? ` en ${detail}` : ''}.`,
        url: '/gastos',
        tag: `tx-${item.id}`,
      }
    } else {
      const lines = items.slice(0, 4).map((item) => {
        const category = categoryNames.get(item.categoryId) || item.note
        const income = item.type === 'income' ? 'ingreso ' : ''
        return `${nameOf(item.createdBy)}: ${income}${money(item.amount)}${category ? ` en ${category}` : ''}`
      })
      if (items.length > 4) lines.push(`y ${items.length - 4} más`)
      message = {
        title: `💸 ${items.length} movimientos nuevos en el hogar`,
        body: lines.join(' · '),
        url: '/gastos',
        tag: `tx-digest-${until.toMillis()}`,
      }
    }
    sent += await sendToUser(recipient.uid, message)
  }
  return sent
}

// ---------------------------------------------------------------------------
// 2) Vencimientos (una vez por día)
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

async function sendDueReminders(householdIds: string[], today: string): Promise<number> {
  let sent = 0
  for (const householdId of householdIds) {
    const members = await getMembers(householdId)
    const withPreferences = await Promise.all(members.map(async (member) => ({
      member,
      preferences: await getPreferences(member.uid),
    })))
    const interested = withPreferences.filter(({ preferences }) => preferences.dueReminders)
    if (interested.length === 0) continue

    const horizon = Math.max(1, ...interested.map(({ preferences }) => preferences.daysBefore))
    const items = await collectDueItems(householdId, today, horizon)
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
  return sent
}

// ---------------------------------------------------------------------------
// 3) Inactividad (una vez por día)
// ---------------------------------------------------------------------------

async function sendInactivityNudges(householdIds: string[]): Promise<number> {
  const now = Date.now()
  const seen = new Set<string>()
  let sent = 0

  for (const householdId of householdIds) {
    for (const member of await getMembers(householdId)) {
      if (seen.has(member.uid)) continue
      seen.add(member.uid)

      const preferences = await getPreferences(member.uid)
      if (!preferences.inactivity || !preferences.lastActiveAt) continue
      const lastActive = preferences.lastActiveAt.toMillis()
      const inactiveDays = Math.floor((now - lastActive) / DAY_MS)
      if (inactiveDays < INACTIVITY_DAYS) continue

      // Primer aviso desde la última vez que entró, o repetir cada INACTIVITY_REPEAT_DAYS.
      const lastNudge = preferences.lastInactivityNudgeAt?.toMillis()
      if (lastNudge && lastNudge > lastActive && now - lastNudge < INACTIVITY_REPEAT_DAYS * DAY_MS) continue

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
  return sent
}

// ---------------------------------------------------------------------------
// Pasada principal
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  // Estado del notificador (solo accesible con la cuenta de servicio: las reglas no lo exponen).
  const stateRef = db.doc('notifier/state')
  const state = (await stateRef.get()).data() ?? {}
  const { today, minutes } = localNow()
  const householdIds = (await db.collection('households').get()).docs.map((item) => item.id)

  // 1) Movimientos nuevos desde la pasada anterior.
  const until = Timestamp.fromMillis(Date.now() - SAFETY_LAG_MS)
  const previous = state.lastTransactionsCheck instanceof Timestamp ? state.lastTransactionsCheck.toMillis() : null
  const since = Timestamp.fromMillis(Math.max(previous ?? until.toMillis() - 30 * 60 * 1000, until.toMillis() - MAX_LOOKBACK_MS))
  let transactionsSent = 0
  if (since.toMillis() < until.toMillis()) {
    for (const householdId of householdIds) {
      transactionsSent += await notifyNewTransactions(householdId, since, until)
    }
  }
  await stateRef.set({ lastTransactionsCheck: until }, { merge: true })
  console.log(`Movimientos: ${transactionsSent} notificaciones enviadas.`)

  // 2) Vencimientos. El estado se guarda antes de enviar: ante un error, mejor perder
  // un aviso que mandarlo repetido en la pasada siguiente.
  const forceDue = force === 'due' || force === 'all'
  if (forceDue || (minutes >= DUE_FROM_MINUTES && minutes < DAILY_UNTIL_MINUTES && state.lastDueRun !== today)) {
    if (!forceDue) await stateRef.set({ lastDueRun: today }, { merge: true })
    console.log(`Vencimientos: ${await sendDueReminders(householdIds, today)} notificaciones enviadas.`)
  }

  // 3) Inactividad.
  const forceInactivity = force === 'inactivity' || force === 'all'
  if (forceInactivity || (minutes >= INACTIVITY_FROM_MINUTES && minutes < DAILY_UNTIL_MINUTES && state.lastInactivityRun !== today)) {
    if (!forceInactivity) await stateRef.set({ lastInactivityRun: today }, { merge: true })
    console.log(`Inactividad: ${await sendInactivityNudges(householdIds)} notificaciones enviadas.`)
  }
}

await main()
