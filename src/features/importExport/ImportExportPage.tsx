import { useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { useAccounts } from '../accounts/accountHooks'
import { useCategories, useTransactions } from '../transactions/transactionHooks'
import { useHouseholdMembers } from '../households/householdHooks'
import { currency, localMonth } from '../dashboard/dashboardUtils'
import type { ImportPreview, ReportRow } from '../../services/importExportService'
import { importExportService } from '../../services/importExportService'
import { useImportTransactions, useInspectImport } from './importExportHooks'
import { useAppSecurity } from '../settings/AppSecurityProvider'
import { privateDisplay } from '../settings/privacyUtils'

export function ImportExportPage() {
  const { user } = useAuth()
  const { privacyHidden } = useAppSecurity()
  const householdId = user?.householdId ?? ''
  const transactions = useTransactions(householdId)
  const accounts = useAccounts(householdId)
  const categories = useCategories(householdId)
  const members = useHouseholdMembers(householdId)
  const inspect = useInspectImport()
  const importMutation = useImportTransactions(householdId)
  const [month, setMonth] = useState(localMonth())
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [fileName, setFileName] = useState('')
  const [importedCount, setImportedCount] = useState<number | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)

  const reportRows: ReportRow[] = useMemo(() => {
    const categoryNames = new Map((categories.data ?? []).map((item) => [item.id, item.name]))
    const accountNames = new Map((accounts.data ?? []).map((item) => [item.id, item.name]))
    const memberNames = new Map((members.data ?? []).map((item) => [item.uid, item.name]))
    return (transactions.data ?? [])
      .filter((transaction) => transaction.date.slice(0, 7) === month)
      .map((transaction) => ({
        date: transaction.date,
        type: transaction.type,
        amount: transaction.amount,
        account: accountNames.get(transaction.accountId) ?? 'Cuenta',
        category: categoryNames.get(transaction.categoryId) ?? 'Categoría',
        note: transaction.note ?? '',
        paidBy: memberNames.get(transaction.paidBy) ?? 'Miembro',
        shared: transaction.shared,
      }))
  }, [transactions.data, categories.data, accounts.data, members.data, month])

  const loading = transactions.isPending || accounts.isPending || categories.isPending || members.isPending
  const error = transactions.error ?? accounts.error ?? categories.error ?? members.error

  async function exportMonth(format: 'excel' | 'pdf') {
    setExportError(null)
    try {
      if (format === 'excel') await importExportService.exportMonthToExcel(month, reportRows)
      else await importExportService.exportMonthToPdf(month, reportRows)
    } catch (exportFailure) {
      setExportError(exportFailure instanceof Error ? exportFailure.message : 'No se pudo generar el archivo.')
    }
  }

  async function selectFile(file: File | undefined) {
    if (!file || !user) return
    setPreview(null)
    setImportedCount(null)
    setFileName(file.name)
    inspect.mutate(
      {
        file,
        accounts: accounts.data ?? [],
        categories: categories.data ?? [],
        members: members.data ?? [],
        user,
      },
      { onSuccess: setPreview },
    )
  }

  const income = reportRows.filter((item) => item.type === 'income').reduce((sum, item) => sum + item.amount, 0)
  const expenses = reportRows.filter((item) => item.type === 'expense').reduce((sum, item) => sum + item.amount, 0)

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-8 pt-6 sm:px-6 sm:pt-10">
      <p className="text-sm font-semibold text-teal-800">Tus datos son tuyos</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Exportar e importar</h1>
      {loading ? <p role="status" className="py-12 text-center font-semibold text-slate-600">Cargando movimientos…</p> : error ? (
        <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error.message}</p>
      ) : (
        <>
          {importedCount !== null && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">Se importaron {importedCount} movimientos.</p>}
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-xl font-extrabold">Exportar un mes</h2>
            {exportError && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{exportError}</p>}
            <label className="mt-3 block max-w-xs text-sm font-semibold text-slate-700">Mes<input className="form-input" type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></label>
            <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm">
              <p>{reportRows.length} movimientos · Ingresos <strong>{privateDisplay(currency.format(income), privacyHidden)}</strong> · Gastos <strong>{privateDisplay(currency.format(expenses), privacyHidden)}</strong></p>
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              <button className="primary-button flex-1 sm:flex-none" disabled={!reportRows.length} onClick={() => void exportMonth('excel')}>Descargar Excel</button>
              <button className="secondary-button flex-1 sm:flex-none" disabled={!reportRows.length} onClick={() => void exportMonth('pdf')}>Descargar PDF</button>
            </div>
          </section>

          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="text-xl font-extrabold">Importar movimientos</h2><p className="mt-1 text-sm leading-6 text-slate-600">Acepta CSV y XLSX. Las cuentas y categorías deben existir previamente.</p></div>
              <button className="secondary-button" onClick={() => importExportService.downloadImportTemplate()}>Descargar plantilla CSV</button>
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-500">Columnas: fecha, tipo (gasto/ingreso), monto, cuenta, categoría; nota, quien_pago y compartido son opcionales.</p>
            <label className="mt-4 block text-sm font-semibold text-slate-700">
              Archivo de movimientos
              <input
                className="form-input"
                type="file"
                accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(event) => void selectFile(event.target.files?.[0])}
              />
            </label>
            {inspect.isPending && <p role="status" className="mt-3 text-sm font-semibold text-teal-800">Revisando {fileName}…</p>}
            {inspect.error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{inspect.error.message}</p>}
            {preview && (
              <div className="mt-4 rounded-xl bg-slate-50 p-4">
                <h3 className="font-bold">Vista previa: {fileName}</h3>
                <p className="mt-1 text-sm text-slate-600">{preview.transactions.length} listos para importar de {preview.totalRows}; {preview.issues.length} filas con errores.</p>
                {preview.transactions.length > 0 && (
                  <ul className="mt-3 space-y-2 text-sm">
                    {preview.transactions.slice(0, 5).map((transaction, index) => (
                      <li key={`${transaction.date}-${index}`} className="flex justify-between gap-3 border-b border-slate-200 pb-2">
                        <span>{transaction.date} · {transaction.type === 'expense' ? 'Gasto' : 'Ingreso'}</span><strong>{privateDisplay(currency.format(transaction.amount), privacyHidden)}</strong>
                      </li>
                    ))}
                  </ul>
                )}
                {preview.issues.length > 0 && (
                  <details className="mt-3">
                    <summary className="cursor-pointer font-semibold text-red-800">Ver errores por fila ({preview.issues.length})</summary>
                    <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-sm text-red-800">
                      {preview.issues.map((issue) => <li key={issue.row}>Fila {issue.row}: {issue.message}</li>)}
                    </ul>
                  </details>
                )}
                {importMutation.error && <p role="alert" className="mt-3 text-sm text-red-800">{importMutation.error.message}</p>}
                <button
                  className="primary-button mt-4 w-full"
                  disabled={!preview.transactions.length || importMutation.isPending}
                  onClick={() => importMutation.mutate(preview.transactions, { onSuccess: (count) => { setImportedCount(count); setPreview(null) } })}
                >
                  {importMutation.isPending ? 'Importando…' : `Importar ${preview.transactions.length} movimientos válidos`}
                </button>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  )
}
