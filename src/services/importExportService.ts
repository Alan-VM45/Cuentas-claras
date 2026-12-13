import { collection, doc, writeBatch } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Account, AppUser, Category, HouseholdMember, Transaction } from '../types'
import { isDemoMode, rejectDemoWrite } from './demoModeService'

export interface ReportRow {
  date: string
  type: 'expense' | 'income'
  amount: number
  account: string
  category: string
  note: string
  paidBy: string
  shared: boolean
}

export interface ImportIssue {
  row: number
  message: string
}

export interface ImportPreview {
  transactions: Omit<Transaction, 'id'>[]
  issues: ImportIssue[]
  totalRows: number
}

function monthSummary(rows: ReportRow[]) {
  const income = rows.filter((item) => item.type === 'income').reduce((sum, item) => sum + item.amount, 0)
  const expenses = rows.filter((item) => item.type === 'expense').reduce((sum, item) => sum + item.amount, 0)
  return { income, expenses, balance: income - expenses }
}

function downloadFile(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '')
  let delimiter = ','
  let inQuotes = false
  let commaCount = 0
  let semicolonCount = 0
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index]
    if (character === '"') {
      if (inQuotes && source[index + 1] === '"') index += 1
      else inQuotes = !inQuotes
    } else if (!inQuotes && (character === '\n' || character === '\r')) break
    else if (!inQuotes && character === ',') commaCount += 1
    else if (!inQuotes && character === ';') semicolonCount += 1
  }
  if (semicolonCount > commaCount) delimiter = ';'

  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  inQuotes = false
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index]
    if (character === '"') {
      if (inQuotes && source[index + 1] === '"') {
        field += '"'
        index += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (!inQuotes && character === delimiter) {
      row.push(field)
      field = ''
    } else if (!inQuotes && (character === '\n' || character === '\r')) {
      if (character === '\r' && source[index + 1] === '\n') index += 1
      row.push(field)
      if (row.some((cell) => cell.trim())) rows.push(row)
      row = []
      field = ''
    } else {
      field += character
    }
  }
  row.push(field)
  if (row.some((cell) => cell.trim())) rows.push(row)
  return rows
}

export const importExportService = {
  async exportMonthToExcel(month: string, rows: ReportRow[]): Promise<void> {
    const XLSX = await import('@e965/xlsx')
    const summary = monthSummary(rows)
    const workbook = XLSX.utils.book_new()
    const summarySheet = XLSX.utils.aoa_to_sheet([
      ['Cuentas Claras', `Resumen ${month}`],
      ['Ingresos', summary.income],
      ['Gastos', summary.expenses],
      ['Diferencia', summary.balance],
      ['Movimientos', rows.length],
    ])
    const transactionsSheet = XLSX.utils.json_to_sheet(rows.map((item) => ({
      Fecha: item.date,
      Tipo: item.type === 'expense' ? 'Gasto' : 'Ingreso',
      Monto: item.amount,
      Cuenta: item.account,
      Categoría: item.category,
      Nota: item.note,
      'Quién pagó': item.paidBy,
      Compartido: item.shared ? 'Sí' : 'No',
    })))
    XLSX.utils.book_append_sheet(workbook, summarySheet, 'Resumen')
    XLSX.utils.book_append_sheet(workbook, transactionsSheet, 'Movimientos')
    downloadFile(
      new Blob([XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      `cuentas-claras-${month}.xlsx`,
    )
  },

  async exportMonthToPdf(month: string, rows: ReportRow[]): Promise<void> {
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
    ])
    const summary = monthSummary(rows)
    const pdf = new jsPDF({ orientation: 'landscape' })
    pdf.setFontSize(18)
    pdf.text('Cuentas Claras', 14, 18)
    pdf.setFontSize(12)
    pdf.text(`Resumen del mes ${month}`, 14, 27)
    pdf.setFontSize(10)
    pdf.text(`Ingresos: ${summary.income.toLocaleString('es-AR')} · Gastos: ${summary.expenses.toLocaleString('es-AR')} · Diferencia: ${summary.balance.toLocaleString('es-AR')}`, 14, 35)
    autoTable(pdf, {
      startY: 42,
      head: [['Fecha', 'Tipo', 'Monto', 'Cuenta', 'Categoría', 'Nota', 'Quién pagó', 'Compartido']],
      body: rows.map((item) => [
        item.date,
        item.type === 'expense' ? 'Gasto' : 'Ingreso',
        item.amount.toLocaleString('es-AR'),
        item.account,
        item.category,
        item.note,
        item.paidBy,
        item.shared ? 'Sí' : 'No',
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [15, 118, 110] },
    })
    pdf.save(`cuentas-claras-${month}.pdf`)
  },

  downloadImportTemplate(): void {
    const rows = [
      ['fecha', 'tipo', 'monto', 'cuenta', 'categoria', 'nota', 'quien_pago', 'compartido'],
      ['2026-01-15', 'gasto', '12500', 'Efectivo', 'Alimentos', 'Compra del mes', '', 'sí'],
    ]
    const csv = rows.map((row) => row.map((field) => `"${field.replaceAll('"', '""')}"`).join(',')).join('\r\n')
    downloadFile(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }), 'plantilla-cuentas-claras.csv')
  },

  async inspectTransactionsFile(
    file: File,
    accounts: Account[],
    categories: Category[],
    members: HouseholdMember[],
    user: Pick<AppUser, 'uid'>,
  ): Promise<ImportPreview> {
    let rawRows: unknown[][]
    const fileExtension = file.name.toLocaleLowerCase().split('.').pop()
    const XLSX = fileExtension === 'xlsx' ? await import('@e965/xlsx') : null
    if (fileExtension === 'csv') {
      rawRows = parseCsv(await file.text())
    } else if (fileExtension === 'xlsx' && XLSX) {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true })
      const firstSheetName = workbook.SheetNames[0]
      if (!firstSheetName) throw new Error('El archivo no contiene hojas para importar.')
      rawRows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[firstSheetName], {
        header: 1,
        raw: true,
        defval: '',
      })
    } else {
      throw new Error('Formato no compatible. Usá un archivo XLSX o CSV.')
    }
    if (rawRows.length < 2) throw new Error('El archivo necesita encabezados y al menos un movimiento.')

    const normalize = (value: unknown) => String(value ?? '')
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
    const headers = rawRows[0].map(normalize)
    const column = (...aliases: string[]) => headers.findIndex((header) => aliases.includes(header))
    const indexes = {
      date: column('fecha', 'date'),
      type: column('tipo', 'type', 'movimiento'),
      amount: column('monto', 'importe', 'amount'),
      account: column('cuenta', 'account'),
      category: column('categoria', 'category'),
      note: column('nota', 'note', 'detalle', 'description'),
      paidBy: column('quien_pago', 'pagado_por', 'paid_by', 'paidby'),
      shared: column('compartido', 'shared'),
    }
    const missing = (['date', 'type', 'amount', 'account', 'category'] as const)
      .filter((key) => indexes[key] < 0)
    if (missing.length) {
      throw new Error(`Faltan columnas obligatorias: ${missing.join(', ')}. Descargá la plantilla para ver el formato.`)
    }

    const lookup = (items: Array<{ id: string; name: string }>) => {
      const values = new Map<string, string>()
      for (const item of items) {
        values.set(normalize(item.name), item.id)
        values.set(normalize(item.id), item.id)
      }
      return values
    }
    const accountIds = lookup(accounts)
    const categoryIds = lookup(categories)
    const memberByName = new Map<string, string>()
    for (const member of members) {
      memberByName.set(normalize(member.name), member.uid)
      memberByName.set(normalize(member.uid), member.uid)
    }
    const issues: ImportIssue[] = []
    const transactions: Omit<Transaction, 'id'>[] = []

    const parseDate = (value: unknown): string | null => {
      if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
      }
      if (typeof value === 'number') {
        const parts = XLSX?.SSF.parse_date_code(value)
        if (parts) return `${parts.y}-${String(parts.m).padStart(2, '0')}-${String(parts.d).padStart(2, '0')}`
      }
      const text = String(value ?? '').trim()
      const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text)
      if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
      const local = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text)
      if (local) return `${local[3]}-${local[2].padStart(2, '0')}-${local[1].padStart(2, '0')}`
      return null
    }
    const parseAmount = (value: unknown): number => {
      if (typeof value === 'number') return value
      let text = String(value ?? '').trim().replace(/[^\d,.-]/g, '')
      if (text.includes(',') && text.includes('.')) {
        text = text.lastIndexOf(',') > text.lastIndexOf('.')
          ? text.replace(/\./g, '').replace(',', '.')
          : text.replace(/,/g, '')
      } else if (text.includes(',')) {
        text = text.replace(',', '.')
      }
      return Number(text)
    }

    for (let index = 1; index < rawRows.length; index += 1) {
      const row = rawRows[index]
      if (row.every((cell) => String(cell ?? '').trim() === '')) continue
      const rowNumber = index + 1
      const date = parseDate(row[indexes.date])
      const typeText = normalize(row[indexes.type])
      const type: Transaction['type'] | null =
        ['gasto', 'egreso', 'expense'].includes(typeText) ? 'expense'
          : ['ingreso', 'income'].includes(typeText) ? 'income'
            : null
      const amount = parseAmount(row[indexes.amount])
      const accountId = accountIds.get(normalize(row[indexes.account]))
      const categoryId = categoryIds.get(normalize(row[indexes.category]))
      const payerText = indexes.paidBy >= 0 ? normalize(row[indexes.paidBy]) : ''
      const paidBy = payerText ? memberByName.get(payerText) : user.uid
      const sharedText = indexes.shared >= 0 ? normalize(row[indexes.shared]) : ''
      const shared = ['si', 'true', '1', 'yes', 'compartido'].includes(sharedText)

      const rowErrors: string[] = []
      if (!date) rowErrors.push('fecha inválida')
      if (!type) rowErrors.push('tipo debe ser gasto o ingreso')
      if (!Number.isFinite(amount) || amount <= 0) rowErrors.push('monto debe ser mayor a cero')
      if (!accountId) rowErrors.push('cuenta no encontrada')
      if (!categoryId) rowErrors.push('categoría no encontrada')
      if (!paidBy) rowErrors.push('persona que pagó no encontrada')
      if (rowErrors.length) {
        issues.push({ row: rowNumber, message: rowErrors.join('; ') })
        continue
      }

      transactions.push({
        date: date ?? '',
        type: type ?? 'expense',
        amount,
        accountId: accountId ?? '',
        categoryId: categoryId ?? '',
        note: indexes.note >= 0 ? String(row[indexes.note] ?? '').trim() : '',
        createdBy: user.uid,
        paidBy: paidBy ?? user.uid,
        shared,
        receipts: [],
      })
    }

    return { transactions, issues, totalRows: Math.max(0, rawRows.length - 1) }
  },

  async importTransactions(householdId: string, transactions: Omit<Transaction, 'id'>[]): Promise<number> {
    if (isDemoMode()) rejectDemoWrite()
    let imported = 0
    for (let index = 0; index < transactions.length; index += 450) {
      const batch = writeBatch(db)
      const chunk = transactions.slice(index, index + 450)
      for (const transaction of chunk) {
        batch.set(doc(collection(db, 'households', householdId, 'transactions')), transaction)
      }
      await batch.commit()
      imported += chunk.length
    }
    return imported
  },
}
