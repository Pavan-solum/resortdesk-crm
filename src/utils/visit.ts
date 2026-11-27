import { format, isValid, parse, parseISO } from 'date-fns'
import type { Lead } from '../types'

export const PURPOSE_OPTIONS = [
  'Leisure / holiday',
  'Family trip',
  'Honeymoon',
  'Corporate / offsite',
  'Wedding / event',
  'Day picnic',
  'Anniversary',
  'Other',
] as const

export function parsePeopleOrDays(raw: string): number | null {
  const digits = raw.replace(/[^\d.]/g, '')
  if (!digits) return null
  const n = Number(digits)
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.round(n)
}

/** Accepts ISO, yyyy-MM-dd, or common sheet date strings / Excel serial via stringified date. */
export function parseVisitDate(raw: string): string {
  const value = raw.trim()
  if (!value) return ''

  // Excel serial date sometimes comes through as a number string
  if (/^\d+(\.\d+)?$/.test(value)) {
    const serial = Number(value)
    if (serial > 20000 && serial < 80000) {
      const excelEpoch = new Date(Date.UTC(1899, 11, 30))
      const date = new Date(excelEpoch.getTime() + serial * 86400000)
      if (isValid(date)) return format(date, 'yyyy-MM-dd')
    }
  }

  const isoTry = parseISO(value)
  if (isValid(isoTry)) return format(isoTry, 'yyyy-MM-dd')

  for (const pattern of ['yyyy-MM-dd', 'dd/MM/yyyy', 'dd-MM-yyyy', 'd MMM yyyy', 'MMM d yyyy']) {
    const parsed = parse(value, pattern, new Date())
    if (isValid(parsed)) return format(parsed, 'yyyy-MM-dd')
  }

  const native = new Date(value)
  if (isValid(native)) return format(native, 'yyyy-MM-dd')
  return value
}

export function formatVisitDate(value: string): string {
  if (!value) return ''
  try {
    const d = parseISO(value.length <= 10 ? `${value}T00:00:00` : value)
    if (isValid(d)) return format(d, 'd MMM yyyy')
  } catch {
    /* ignore */
  }
  return value
}

export function visitSummary(lead: Pick<Lead, 'visitDate' | 'purpose' | 'days' | 'people'>): string {
  const parts: string[] = []
  if (lead.visitDate) parts.push(formatVisitDate(lead.visitDate))
  if (lead.purpose) parts.push(lead.purpose)
  if (lead.days) parts.push(`${lead.days} day${lead.days === 1 ? '' : 's'}`)
  if (lead.people) parts.push(`${lead.people} guest${lead.people === 1 ? '' : 's'}`)
  return parts.join(' · ')
}
