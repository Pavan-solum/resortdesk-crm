import { normalizePhone } from './phone'
import { parsePeopleOrDays, parseVisitDate } from './visit'

export interface ParsedExcelLead {
  phone: string
  name: string
  notes: string
  visitDate: string
  purpose: string
  days: number | null
  people: number | null
}

export interface ImportResult {
  imported: ParsedExcelLead[]
  skippedDuplicates: number
  skippedInvalid: number
  totalRows: number
}

export interface ColumnMapping {
  phone: string
  name: string
  notes: string
  visitDate: string
  purpose: string
  days: string
  people: string
  /** Extra sheet columns to append into Notes */
  extras: string[]
}

export interface WorkbookPreview {
  fileName: string
  sheetName: string
  headers: string[]
  rows: Record<string, unknown>[]
  suggested: ColumnMapping
}

const PHONE_KEYS = [
  'phone',
  'mobile',
  'phonenumber',
  'phone number',
  'mob',
  'contact',
  'contactnumber',
  'contact number',
  'whatsapp',
]
const NAME_KEYS = [
  'name',
  'guest',
  'guestname',
  'guest name',
  'fullname',
  'full name',
  'customer',
  'customer name',
]
const NOTES_KEYS = ['notes', 'note', 'remarks', 'remark', 'comment', 'comments', 'message']
const DATE_KEYS = [
  'date',
  'visit date',
  'visitdate',
  'check in',
  'checkin',
  'check-in',
  'arrival',
  'arrival date',
  'preferred date',
  'preferred booking date',
  'booking date',
  'what is your preferred booking date',
]
const PURPOSE_KEYS = [
  'purpose',
  'purpose of visit',
  'purposeofvisit',
  'reason',
  'occasion',
  'visit purpose',
  'what are you planning',
  'planning',
]
const DAYS_KEYS = [
  'days',
  'number of days',
  'no of days',
  'nights',
  'stay days',
  'duration',
]
const PEOPLE_KEYS = [
  'people',
  'persons',
  'guests',
  'number of people',
  'number of peoples',
  'no of people',
  'no of guests',
  'pax',
  'adults',
  'how many guests are expected',
  'guests are expected',
]
const NOTES_FOLLOWUP_KEYS = [
  'follow up',
  'followup',
  'follow up1',
  'follow up 1',
  'follow up2',
  'follow up 2',
]

function normalizeHeader(value: string): string {
  return value
    .toLowerCase()
    .replace(/[_?/!,.\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function cellValue(row: Record<string, unknown>, header: string): string {
  if (!header) return ''
  const val = row[header]
  if (val == null) return ''
  return String(val).trim()
}

function guessHeader(headers: string[], keys: string[]): string {
  for (const header of headers) {
    const normalized = normalizeHeader(header)
    if (keys.includes(normalized)) return header
  }
  for (const header of headers) {
    const normalized = normalizeHeader(header)
    if (keys.some((key) => normalized.includes(key))) return header
  }
  return ''
}

export function suggestMapping(headers: string[]): ColumnMapping {
  const notes =
    guessHeader(headers, NOTES_KEYS) || guessHeader(headers, NOTES_FOLLOWUP_KEYS)

  const used = new Set(
    [
      guessHeader(headers, PHONE_KEYS),
      guessHeader(headers, NAME_KEYS),
      notes,
      guessHeader(headers, DATE_KEYS),
      guessHeader(headers, PURPOSE_KEYS),
      guessHeader(headers, DAYS_KEYS),
      guessHeader(headers, PEOPLE_KEYS),
    ].filter(Boolean),
  )

  // Prefer leftover form fields (email, platform, extra follow-ups) as Notes extras
  const extras = headers.filter((header) => {
    if (used.has(header)) return false
    const normalized = normalizeHeader(header)
    return (
      normalized === 'email' ||
      normalized === 'platform' ||
      normalized.includes('follow up') ||
      normalized.includes('followup')
    )
  })

  return {
    phone: guessHeader(headers, PHONE_KEYS),
    name: guessHeader(headers, NAME_KEYS),
    notes,
    visitDate: guessHeader(headers, DATE_KEYS),
    purpose: guessHeader(headers, PURPOSE_KEYS),
    days: guessHeader(headers, DAYS_KEYS),
    people: guessHeader(headers, PEOPLE_KEYS),
    extras,
  }
}

export async function readWorkbookPreview(
  buffer: ArrayBuffer,
  fileName: string,
): Promise<WorkbookPreview> {
  const XLSX = await import('xlsx')
  const workbook = XLSX.read(buffer, { type: 'array' })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) {
    throw new Error('Workbook has no sheets')
  }

  const sheet = workbook.Sheets[sheetName]
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' })
  const headers =
    rows.length > 0
      ? Object.keys(rows[0]).filter((h) => h.trim() !== '')
      : ((XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })[0] as string[]) ?? [])
          .map((h) => String(h ?? '').trim())
          .filter(Boolean)

  if (headers.length === 0) {
    throw new Error('No column headers found in the first sheet')
  }

  return {
    fileName,
    sheetName,
    headers,
    rows,
    suggested: suggestMapping(headers),
  }
}

export function applyColumnMapping(
  rows: Record<string, unknown>[],
  mapping: ColumnMapping,
  existingPhones: Set<string>,
): ImportResult {
  if (!mapping.phone) {
    return {
      imported: [],
      skippedDuplicates: 0,
      skippedInvalid: rows.length,
      totalRows: rows.length,
    }
  }

  const seen = new Set(existingPhones)
  const imported: ParsedExcelLead[] = []
  let skippedDuplicates = 0
  let skippedInvalid = 0

  for (const row of rows) {
    const phone = normalizePhone(cellValue(row, mapping.phone))
    if (!phone) {
      skippedInvalid += 1
      continue
    }
    if (seen.has(phone)) {
      skippedDuplicates += 1
      continue
    }
    seen.add(phone)

    const name = mapping.name ? cellValue(row, mapping.name) : ''
    const baseNotes = mapping.notes ? cellValue(row, mapping.notes) : ''
    const visitDate = mapping.visitDate
      ? parseVisitDate(cellValue(row, mapping.visitDate))
      : ''
    const purpose = mapping.purpose ? cellValue(row, mapping.purpose) : ''
    const days = mapping.days ? parsePeopleOrDays(cellValue(row, mapping.days)) : null
    const people = mapping.people ? parsePeopleOrDays(cellValue(row, mapping.people)) : null

    const extraParts = mapping.extras
      .map((header) => {
        const value = cellValue(row, header)
        if (!value) return ''
        return `${header}: ${value}`
      })
      .filter(Boolean)

    const notes = [...(baseNotes ? [baseNotes] : []), ...extraParts].join(' · ')

    imported.push({ phone, name, notes, visitDate, purpose, days, people })
  }

  return {
    imported,
    skippedDuplicates,
    skippedInvalid,
    totalRows: rows.length,
  }
}

/** Legacy helper — auto-detect then map. */
export async function parseExcelFile(
  buffer: ArrayBuffer,
  existingPhones: Set<string>,
): Promise<ImportResult> {
  const preview = await readWorkbookPreview(buffer, 'upload.xlsx')
  return applyColumnMapping(preview.rows, preview.suggested, existingPhones)
}
