import { normalizePhone } from './phone'

export interface ParsedExcelLead {
  phone: string
  name: string
  notes: string
}

export interface ImportResult {
  imported: ParsedExcelLead[]
  skippedDuplicates: number
  skippedInvalid: number
  totalRows: number
}

const PHONE_KEYS = ['phone', 'mobile', 'phonenumber', 'phone number', 'mob', 'contact', 'contactnumber', 'contact number']
const NAME_KEYS = ['name', 'guest', 'guestname', 'guest name', 'fullname', 'full name', 'customer']
const NOTES_KEYS = ['notes', 'note', 'remarks', 'remark', 'comment', 'comments']

function pickColumn(row: Record<string, unknown>, keys: string[]): string {
  const map = new Map<string, unknown>()
  for (const [k, v] of Object.entries(row)) {
    map.set(k.toLowerCase().replace(/[_\-]/g, ' ').trim(), v)
  }
  for (const key of keys) {
    if (map.has(key)) {
      const val = map.get(key)
      if (val == null) return ''
      return String(val).trim()
    }
  }
  return ''
}

export async function parseExcelFile(
  buffer: ArrayBuffer,
  existingPhones: Set<string>,
): Promise<ImportResult> {
  const XLSX = await import('xlsx')
  const workbook = XLSX.read(buffer, { type: 'array' })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) {
    return { imported: [], skippedDuplicates: 0, skippedInvalid: 0, totalRows: 0 }
  }

  const sheet = workbook.Sheets[sheetName]
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' })

  const seen = new Set(existingPhones)
  const imported: ParsedExcelLead[] = []
  let skippedDuplicates = 0
  let skippedInvalid = 0

  for (const row of rows) {
    const phoneRaw = pickColumn(row, PHONE_KEYS)
    const phone = normalizePhone(phoneRaw)
    if (!phone) {
      skippedInvalid += 1
      continue
    }
    if (seen.has(phone)) {
      skippedDuplicates += 1
      continue
    }
    seen.add(phone)
    imported.push({
      phone,
      name: pickColumn(row, NAME_KEYS),
      notes: pickColumn(row, NOTES_KEYS),
    })
  }

  return {
    imported,
    skippedDuplicates,
    skippedInvalid,
    totalRows: rows.length,
  }
}
