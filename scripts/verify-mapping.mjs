import * as XLSX from 'xlsx'
import { readFileSync, writeFileSync, unlinkSync } from 'fs'
import { join } from 'path'

// Inline copies of mapping helpers (mirrors src/utils/excel.ts + visit.ts)
function normalizePhone(raw) {
  const digits = String(raw).trim().replace(/\D/g, '')
  if (!digits) return ''
  if (digits.length > 10) return digits.slice(-10)
  return digits
}

function normalizeHeader(value) {
  return value
    .toLowerCase()
    .replace(/[_?/!,.\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const PHONE_KEYS = ['phone', 'mobile', 'phonenumber', 'phone number', 'mob', 'contact', 'whatsapp']
const NAME_KEYS = ['name', 'guest', 'fullname', 'full name', 'customer', 'customer name']
const NOTES_KEYS = ['notes', 'note', 'remarks', 'remark', 'comment', 'comments', 'message']
const DATE_KEYS = [
  'date', 'visit date', 'check in', 'checkin', 'arrival', 'preferred date',
  'preferred booking date', 'booking date', 'what is your preferred booking date',
]
const PURPOSE_KEYS = [
  'purpose', 'purpose of visit', 'reason', 'occasion', 'visit purpose',
  'what are you planning', 'planning',
]
const DAYS_KEYS = ['days', 'number of days', 'no of days', 'nights', 'stay days', 'duration']
const PEOPLE_KEYS = [
  'people', 'persons', 'guests', 'number of people', 'no of guests', 'pax', 'adults',
  'how many guests are expected', 'guests are expected',
]
const NOTES_FOLLOWUP_KEYS = ['follow up', 'followup', 'follow up1', 'follow up 1', 'follow up2', 'follow up 2']

function guessHeader(headers, keys) {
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

function suggestMapping(headers) {
  const notes = guessHeader(headers, NOTES_KEYS) || guessHeader(headers, NOTES_FOLLOWUP_KEYS)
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

function cellValue(row, header) {
  if (!header) return ''
  const val = row[header]
  if (val == null) return ''
  return String(val).trim()
}

const headers = [
  'platform',
  'what_are_you_planning?',
  'how_many_guests_are_expected?',
  'what_is_your_preferred_booking_date?',
  'full_name',
  'phone_number',
  'email',
  'Follow Up1',
  'Follow up 2',
]

const mapping = suggestMapping(headers)
console.log('\n=== AUTO-MAPPING FOR YOUR SHEET ===')
console.log(JSON.stringify(mapping, null, 2))

const expected = {
  phone: 'phone_number',
  name: 'full_name',
  purpose: 'what_are_you_planning?',
  people: 'how_many_guests_are_expected?',
  visitDate: 'what_is_your_preferred_booking_date?',
}
const checks = Object.entries(expected).map(([field, header]) => ({
  field,
  expected: header,
  actual: mapping[field],
  ok: mapping[field] === header,
}))
console.log('\n=== FIELD CHECKS ===')
console.table(checks)

// Create a real workbook and round-trip import
const rows = [
  {
    platform: 'Instagram',
    'what_are_you_planning?': 'Family trip',
    'how_many_guests_are_expected?': 4,
    'what_is_your_preferred_booking_date?': '2025-12-15',
    full_name: 'Test Guest',
    phone_number: '9876500001',
    email: 'test@email.com',
    'Follow Up1': 'Asked for cottage quote',
    'Follow up 2': 'Call after 5 PM',
  },
  {
    platform: 'WhatsApp',
    'what_are_you_planning?': 'Honeymoon',
    'how_many_guests_are_expected?': 2,
    'what_is_your_preferred_booking_date?': '2026-01-10',
    full_name: 'Second Guest',
    phone_number: '9876500002',
    email: 'two@email.com',
    'Follow Up1': '',
    'Follow up 2': '',
  },
]

const out = join(process.cwd(), 'verify-form-headers.xlsx')
const sheet = XLSX.utils.json_to_sheet(rows)
const book = XLSX.utils.book_new()
XLSX.utils.book_append_sheet(book, sheet, 'Leads')
XLSX.writeFile(book, out)

const workbook = XLSX.read(readFileSync(out), { type: 'buffer' })
const parsedRows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: '' })
const fileHeaders = Object.keys(parsedRows[0])
const fileMapping = suggestMapping(fileHeaders)

const imported = []
const seen = new Set()
for (const row of parsedRows) {
  const phone = normalizePhone(cellValue(row, fileMapping.phone))
  if (!phone || seen.has(phone)) continue
  seen.add(phone)
  const extras = fileMapping.extras
    .map((h) => {
      const v = cellValue(row, h)
      return v ? `${h}: ${v}` : ''
    })
    .filter(Boolean)
  const baseNotes = fileMapping.notes ? cellValue(row, fileMapping.notes) : ''
  imported.push({
    phone,
    name: cellValue(row, fileMapping.name),
    purpose: cellValue(row, fileMapping.purpose),
    people: cellValue(row, fileMapping.people),
    visitDate: cellValue(row, fileMapping.visitDate),
    notes: [...(baseNotes ? [baseNotes] : []), ...extras].join(' · '),
    days: fileMapping.days ? cellValue(row, fileMapping.days) : null,
  })
}

console.log('\n=== IMPORTED SAMPLE ROWS ===')
console.log(JSON.stringify(imported, null, 2))

const allOk = checks.every((c) => c.ok) && imported.length === 2
console.log('\n=== VERDICT ===')
console.log(allOk ? 'PASS: headers map correctly and import works' : 'FAIL: mapping issues found')
console.log('Note: Number of days has no matching column in this sheet (expected).')

unlinkSync(out)
process.exit(allOk ? 0 : 1)
