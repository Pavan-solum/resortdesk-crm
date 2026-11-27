import { useRef, useState } from 'react'
import { Download, FileSpreadsheet, Upload } from 'lucide-react'
import { parseExcelFile, type ImportResult } from '../utils/excel'
import type { ParsedExcelLead } from '../utils/excel'

interface ImportViewProps {
  existingPhones: Set<string>
  onImport: (rows: ParsedExcelLead[]) => number
  onToast: (message: string) => void
}

async function downloadSampleWorkbook() {
  const XLSX = await import('xlsx')
  const rows = [
    { Phone: '9811122233', Name: 'Sample Guest', Notes: '2 nights · lake view' },
    { Phone: '9822233344', Name: 'Demo Family', Notes: 'Weekend enquiry' },
    { Phone: '9833344455', Name: '', Notes: 'Call back after 6 PM' },
  ]
  const sheet = XLSX.utils.json_to_sheet(rows)
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, sheet, 'Leads')
  XLSX.writeFile(book, 'resortdesk-sample-leads.xlsx')
}

export function ImportView({ existingPhones, onImport, onToast }: ImportViewProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)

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
    try {
      const buffer = await file.arrayBuffer()
      const parsed = await parseExcelFile(buffer, existingPhones)
      setResult(parsed)
      if (parsed.imported.length > 0) {
        const count = onImport(parsed.imported)
        onToast(`Imported ${count} lead${count === 1 ? '' : 's'}`)
      } else {
        onToast('No new leads to import')
      }
    } catch {
      onToast('Could not read that workbook')
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div className="import-panel">
      <section className="panel">
        <h2>Import leads from Excel</h2>
        <p>
          Choose an .xlsx workbook. The first sheet needs a Phone, Mobile, or Phone Number
          column. Name and Notes are optional. Duplicate phones are skipped.
        </p>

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
        <h2>Workbook tips</h2>
        <p>Keep the first row as headers. ResortDesk reads the first worksheet only.</p>
        <ul className="hint-list">
          <li>
            <strong>Phone</strong> — required (also accepts Mobile / Phone Number)
          </li>
          <li>
            <strong>Name</strong> — optional guest name
          </li>
          <li>
            <strong>Notes</strong> — optional stay preferences or remarks
          </li>
          <li>Existing phone numbers are never re-imported</li>
          <li>Imported leads are assigned to the staff member currently signed in</li>
        </ul>
      </section>
    </div>
  )
}
