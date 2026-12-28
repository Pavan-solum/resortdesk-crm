import { useMemo, useRef, useState } from 'react'
import { Check, Download, FileSpreadsheet, Upload, X } from 'lucide-react'
import {
  applyColumnMapping,
  readWorkbookPreview,
  type ColumnMapping,
  type ImportResult,
  type WorkbookPreview,
} from '../utils/excel'
import type { ParsedExcelLead } from '../utils/excel'
import { formatVisitDate } from '../utils/visit'

interface ImportViewProps {
  existingPhones: Set<string>
  onImport: (rows: ParsedExcelLead[]) => number | Promise<number>
  onToast: (message: string) => void
}

const MAP_FIELDS: Array<{
  key: keyof Omit<ColumnMapping, 'extras'>
  label: string
  required?: boolean
}> = [
  { key: 'phone', label: 'Phone', required: true },
  { key: 'name', label: 'Name' },
  { key: 'visitDate', label: 'Visit date' },
  { key: 'purpose', label: 'Purpose of visit' },
  { key: 'days', label: 'Number of days' },
  { key: 'people', label: 'Number of people' },
  { key: 'notes', label: 'Notes' },
]

async function downloadSampleWorkbook() {
  const XLSX = await import('xlsx')
  const rows = [
    {
      Phone: '9811122233',
      Name: 'Sample Guest',
      Date: '2025-12-12',
      'Purpose of visit': 'Family trip',
      Days: 3,
      People: 4,
      Notes: 'Prefers lake view',
      Email: 'sample@email.com',
    },
    {
      Phone: '9822233344',
      Name: 'Demo Family',
      Date: '2025-12-20',
      'Purpose of visit': 'Leisure / holiday',
      Days: 2,
      People: 3,
      Notes: 'Weekend enquiry',
      Email: 'family@email.com',
    },
    {
      Phone: '9833344455',
      Name: '',
      Date: '2026-01-05',
      'Purpose of visit': 'Day picnic',
      Days: 1,
      People: 8,
      Notes: 'Call back after 6 PM',
      Email: '',
    },
  ]
  const sheet = XLSX.utils.json_to_sheet(rows)
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, sheet, 'Leads')
  XLSX.writeFile(book, 'resortdesk-sample-leads.xlsx')
}

function previewCell(row: Record<string, unknown>, header: string): string {
  if (!header) return '—'
  const value = row[header]
  if (value == null || String(value).trim() === '') return '—'
  return String(value)
}

export function ImportView({ existingPhones, onImport, onToast }: ImportViewProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<WorkbookPreview | null>(null)
  const [mapping, setMapping] = useState<ColumnMapping | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)

  const previewRows = useMemo(() => preview?.rows.slice(0, 3) ?? [], [preview])

  const mappedCount = useMemo(() => {
    if (!preview || !mapping?.phone) return 0
    return preview.rows.filter((row) => {
      const raw = row[mapping.phone]
      return raw != null && String(raw).trim() !== ''
    }).length
  }, [preview, mapping])

  async function handleFile(file: File | undefined) {
    if (!file) return
    const ok =
      file.name.toLowerCase().endsWith('.xlsx') ||
      file.name.toLowerCase().endsWith('.xls') ||
      file.name.toLowerCase().endsWith('.csv') ||
      file.type.includes('sheet') ||
      file.type.includes('excel') ||
      file.type.includes('csv')
    if (!ok) {
      onToast('Please choose an .xlsx or .csv workbook')
      return
    }

    setBusy(true)
    setResult(null)
    try {
      const buffer = await file.arrayBuffer()
      const next = await readWorkbookPreview(buffer, file.name)
      setPreview(next)
      setMapping(next.suggested)
      onToast(`Loaded ${next.headers.length} columns — map them below`)
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not read that workbook')
      setPreview(null)
      setMapping(null)
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  function updateMapping(patch: Partial<ColumnMapping>) {
    setMapping((prev) => (prev ? { ...prev, ...patch } : prev))
  }

  function toggleExtra(header: string) {
    setMapping((prev) => {
      if (!prev) return prev
      const extras = prev.extras.includes(header)
        ? prev.extras.filter((h) => h !== header)
        : [...prev.extras, header]
      return { ...prev, extras }
    })
  }

  function clearPreview() {
    setPreview(null)
    setMapping(null)
  }

  async function confirmImport() {
    if (!preview || !mapping) return
    if (!mapping.phone) {
      onToast('Select a Phone column to continue')
      return
    }

    const parsed = applyColumnMapping(preview.rows, mapping, existingPhones)
    setResult(parsed)
    if (parsed.imported.length > 0) {
      setBusy(true)
      try {
        const count = await onImport(parsed.imported)
        onToast(`Imported ${count} lead${count === 1 ? '' : 's'}`)
        clearPreview()
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Import failed')
      } finally {
        setBusy(false)
      }
    } else {
      onToast('No new leads to import with this mapping')
    }
  }

  const reserved = new Set(
    mapping
      ? [
          mapping.phone,
          mapping.name,
          mapping.notes,
          mapping.visitDate,
          mapping.purpose,
          mapping.days,
          mapping.people,
        ].filter(Boolean)
      : [],
  )
  const extraCandidates = preview?.headers.filter((h) => !reserved.has(h)) ?? []

  return (
    <div className="import-panel">
      <section className="panel">
        <h2>Import leads from Excel</h2>
        <p>
          Upload a workbook, then map Phone, visit date, purpose, days, people, and notes.
          Extra columns can still be added into Notes.
        </p>

        {!preview ? (
          <div
            className={`dropzone${dragOver ? ' dragover' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragOver(false)
              void handleFile(e.dataTransfer.files[0])
            }}
          >
            <FileSpreadsheet size={32} color="#0b5f5c" />
            <strong>{busy ? 'Reading workbook…' : 'Drop your .xlsx here'}</strong>
            <span>or browse from your device</span>
            <div className="dropzone-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => inputRef.current?.click()}
              >
                <Upload size={16} /> Choose file
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  void downloadSampleWorkbook().then(() =>
                    onToast('Sample workbook downloaded'),
                  )
                }}
              >
                <Download size={16} /> Sample .xlsx
              </button>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              hidden
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
          </div>
        ) : null}

        {preview && mapping ? (
          <div className="mapping-panel">
            <div className="mapping-head">
              <div>
                <strong>{preview.fileName}</strong>
                <span>
                  Sheet “{preview.sheetName}” · {preview.rows.length} rows ·{' '}
                  {preview.headers.length} columns
                </span>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearPreview}>
                <X size={14} /> Change file
              </button>
            </div>

            <div className="mapping-grid mapping-grid-wide">
              {MAP_FIELDS.map((field) => (
                <div className="field" key={field.key}>
                  <label htmlFor={`map-${field.key}`}>
                    {field.label}
                    {field.required ? ' *' : ''}
                  </label>
                  <select
                    id={`map-${field.key}`}
                    value={mapping[field.key]}
                    onChange={(e) => updateMapping({ [field.key]: e.target.value })}
                  >
                    <option value="">
                      {field.required ? 'Select column…' : 'Don’t import'}
                    </option>
                    {preview.headers.map((header) => (
                      <option key={header} value={header}>
                        {header}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            {extraCandidates.length > 0 ? (
              <div className="field" style={{ marginTop: '0.85rem' }}>
                <label>Also add these columns into Notes</label>
                <div className="column-chips">
                  {extraCandidates.map((header) => {
                    const active = mapping.extras.includes(header)
                    return (
                      <button
                        key={header}
                        type="button"
                        className={`pill${active ? ' active' : ''}`}
                        onClick={() => toggleExtra(header)}
                      >
                        {active ? <Check size={12} /> : null}
                        {header}
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}

            <div className="mapping-preview">
              <div className="section-head">
                <h2>Preview</h2>
                <span>
                  {mappedCount} row{mappedCount === 1 ? '' : 's'} with phone
                </span>
              </div>
              <div className="preview-table-wrap">
                <table className="preview-table">
                  <thead>
                    <tr>
                      <th>Phone</th>
                      <th>Name</th>
                      <th>Date</th>
                      <th>Purpose</th>
                      <th>Days</th>
                      <th>People</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row, index) => (
                      <tr key={index}>
                        <td>{previewCell(row, mapping.phone)}</td>
                        <td>{previewCell(row, mapping.name)}</td>
                        <td>
                          {mapping.visitDate
                            ? formatVisitDate(previewCell(row, mapping.visitDate)) ||
                              previewCell(row, mapping.visitDate)
                            : '—'}
                        </td>
                        <td>{previewCell(row, mapping.purpose)}</td>
                        <td>{previewCell(row, mapping.days)}</td>
                        <td>{previewCell(row, mapping.people)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="form-actions" style={{ marginTop: '1rem' }}>
              <button type="button" className="btn btn-secondary" onClick={clearPreview}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!mapping.phone}
                onClick={confirmImport}
              >
                Import {mappedCount || ''} lead{mappedCount === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        ) : null}

        {result ? (
          <div className="import-result" role="status">
            <strong>
              Imported {result.imported.length} of {result.totalRows} row
              {result.totalRows === 1 ? '' : 's'}
            </strong>
            <span>Skipped duplicates: {result.skippedDuplicates}</span>
            <span>Skipped without phone: {result.skippedInvalid}</span>
          </div>
        ) : null}
      </section>

      <section className="panel">
        <h2>Suggested sheet columns</h2>
        <p>Headers can use any of these names — ResortDesk will auto-suggest the mapping.</p>
        <ul className="hint-list">
          <li>
            <strong>Phone</strong> — required
          </li>
          <li>
            <strong>Date / Check-in / Visit date</strong>
          </li>
          <li>
            <strong>Purpose of visit</strong>
          </li>
          <li>
            <strong>Days / Nights</strong>
          </li>
          <li>
            <strong>People / Guests / Pax</strong>
          </li>
          <li>
            <strong>Name</strong> and <strong>Notes</strong> — optional
          </li>
        </ul>
      </section>
    </div>
  )
}
