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

interface ImportViewProps {
  existingPhones: Set<string>
  onImport: (rows: ParsedExcelLead[]) => number
  onToast: (message: string) => void
}

async function downloadSampleWorkbook() {
  const XLSX = await import('xlsx')
  const rows = [
    {
      Phone: '9811122233',
      Name: 'Sample Guest',
      Notes: 'Prefers lake view',
      Email: 'sample@email.com',
      'Check-in': '12 Dec',
      Guests: '4',
    },
    {
      Phone: '9822233344',
      Name: 'Demo Family',
      Notes: 'Weekend enquiry',
      Email: 'family@email.com',
      'Check-in': '20 Dec',
      Guests: '3',
    },
    {
      Phone: '9833344455',
      Name: '',
      Notes: 'Call back after 6 PM',
      Email: '',
      'Check-in': '5 Jan',
      Guests: '2',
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
      file.type.includes('sheet') ||
      file.type.includes('excel')
    if (!ok) {
      onToast('Please choose an .xlsx workbook')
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

  function confirmImport() {
    if (!preview || !mapping) return
    if (!mapping.phone) {
      onToast('Select a Phone column to continue')
      return
    }

    const parsed = applyColumnMapping(preview.rows, mapping, existingPhones)
    setResult(parsed)
    if (parsed.imported.length > 0) {
      const count = onImport(parsed.imported)
      onToast(`Imported ${count} lead${count === 1 ? '' : 's'}`)
      clearPreview()
    } else {
      onToast('No new leads to import with this mapping')
    }
  }

  const reserved = new Set(
    [mapping?.phone, mapping?.name, mapping?.notes].filter(Boolean) as string[],
  )
  const extraCandidates = preview?.headers.filter((h) => !reserved.has(h)) ?? []

  return (
    <div className="import-panel">
      <section className="panel">
        <h2>Import leads from Excel</h2>
        <p>
          Upload a workbook, then choose which columns map to Phone, Name, and Notes.
          You can also pull extra columns into Notes.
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
              accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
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

            <div className="mapping-grid">
              <div className="field">
                <label htmlFor="map-phone">Phone column *</label>
                <select
                  id="map-phone"
                  value={mapping.phone}
                  onChange={(e) => updateMapping({ phone: e.target.value })}
                >
                  <option value="">Select column…</option>
                  {preview.headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="map-name">Name column</label>
                <select
                  id="map-name"
                  value={mapping.name}
                  onChange={(e) => updateMapping({ name: e.target.value })}
                >
                  <option value="">Don’t import</option>
                  {preview.headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="map-notes">Notes column</label>
                <select
                  id="map-notes"
                  value={mapping.notes}
                  onChange={(e) => updateMapping({ notes: e.target.value })}
                >
                  <option value="">Don’t import</option>
                  {preview.headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </div>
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
                      <th>Notes / extras</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row, index) => {
                      const extras = mapping.extras
                        .map((h) => {
                          const v = previewCell(row, h)
                          return v === '—' ? '' : `${h}: ${v}`
                        })
                        .filter(Boolean)
                        .join(' · ')
                      const notesBase = previewCell(row, mapping.notes)
                      const notes =
                        [notesBase !== '—' ? notesBase : '', extras].filter(Boolean).join(' · ') ||
                        '—'
                      return (
                        <tr key={index}>
                          <td>{previewCell(row, mapping.phone)}</td>
                          <td>{previewCell(row, mapping.name)}</td>
                          <td>{notes}</td>
                        </tr>
                      )
                    })}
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
        <h2>How column mapping works</h2>
        <p>ResortDesk suggests columns automatically. You can change them before importing.</p>
        <ul className="hint-list">
          <li>
            <strong>Phone</strong> — required. Pick Mobile, Contact, WhatsApp, etc.
          </li>
          <li>
            <strong>Name</strong> — optional guest / customer name
          </li>
          <li>
            <strong>Notes</strong> — optional remarks column
          </li>
          <li>
            <strong>Extra columns</strong> — e.g. Email, Check-in, Guests — appended into Notes
          </li>
          <li>Duplicate phones are skipped · leads go to the signed-in staff member</li>
        </ul>
      </section>
    </div>
  )
}
