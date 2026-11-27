import {
  format,
  isBefore,
  isToday,
  isTomorrow,
  parseISO,
} from 'date-fns'

export function followUpLabel(iso: string | null): string {
  if (!iso) return 'No follow-up'
  const d = parseISO(iso)
  if (isOverdue(iso)) return `Overdue · ${format(d, 'd MMM · h:mm a')}`
  if (isToday(d)) return `Today · ${format(d, 'h:mm a')}`
  if (isTomorrow(d)) return `Tomorrow · ${format(d, 'h:mm a')}`
  return format(d, 'd MMM · h:mm a')
}

export function isOverdue(iso: string | null): boolean {
  if (!iso) return false
  return isBefore(parseISO(iso), new Date())
}

export function isDueToday(iso: string | null): boolean {
  if (!iso) return false
  const d = parseISO(iso)
  return isToday(d) && !isBefore(d, new Date())
}

export function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return ''
  const d = parseISO(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fromDatetimeLocalValue(value: string): string | null {
  if (!value) return null
  return new Date(value).toISOString()
}

export function relativeDay(iso: string): string {
  const d = parseISO(iso)
  if (isToday(d)) return 'Today'
  return format(d, 'd MMM')
}

export function snoozeInHours(hours: number): string {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()
}

export function snoozeTomorrowMorning(hour = 10): string {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setHours(hour, 0, 0, 0)
  return d.toISOString()
}

export function snoozeInDays(days: number, hour = 11): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  d.setHours(hour, 0, 0, 0)
  return d.toISOString()
}
