import { addMinutes, isValid, parseISO } from 'date-fns'
import type { Lead } from '../types'
import { STATUS_LABELS } from '../types'
import { formatPhone, telLink, whatsappLink } from './phone'
import { visitSummary } from './visit'

export interface CalendarEventOptions {
  durationMinutes?: number
  reminderMinutes?: number
}

const DEFAULT_DURATION_MINUTES = 30
const DEFAULT_REMINDER_MINUTES = 15

function toIcsUtcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

/** Fold long ICS content lines to <= 75 UTF-8 chars per RFC 5545. */
function foldIcsLine(line: string): string {
  const max = 74
  if (line.length <= max) return line
  const out: string[] = []
  let i = 0
  while (i < line.length) {
    out.push(i === 0 ? line.slice(0, max) : ` ${line.slice(i, i + max - 1)}`)
    i += i === 0 ? max : max - 1
  }
  return out.join('\r\n')
}

export function buildEventDetails(lead: Lead): {
  title: string
  description: string
  start: Date
  end: Date
} | null {
  if (!lead.followUpAt) return null
  const start = parseISO(lead.followUpAt)
  if (!isValid(start)) return null
  const end = addMinutes(start, DEFAULT_DURATION_MINUTES)

  const displayName = lead.name.trim() || 'Unnamed enquiry'
  const title = `Follow up: ${displayName} (${formatPhone(lead.phone)})`

  const lines: string[] = [
    `Status: ${STATUS_LABELS[lead.status]}`,
    `Phone: ${formatPhone(lead.phone)}`,
    `Call: ${telLink(lead.phone)}`,
    `WhatsApp: ${whatsappLink(lead.phone)}`,
  ]
  const visit = visitSummary(lead)
  if (visit) lines.push(`Stay details: ${visit}`)
  if (lead.notes.trim()) lines.push(`Notes: ${lead.notes.trim()}`)

  return { title, description: lines.join('\n'), start, end }
}

function buildVEvent(
  lead: Lead,
  opts: CalendarEventOptions = {},
): string | null {
  const duration = opts.durationMinutes ?? DEFAULT_DURATION_MINUTES
  const reminder = opts.reminderMinutes ?? DEFAULT_REMINDER_MINUTES
  const details = buildEventDetails(lead)
  if (!details) return null

  const end = addMinutes(details.start, duration)
  const nowStamp = toIcsUtcStamp(new Date())
  const uid = `followup-${lead.id}@resortdesk-crm`

  const lines = [
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(uid)}`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${toIcsUtcStamp(details.start)}`,
    `DTEND:${toIcsUtcStamp(end)}`,
    `SUMMARY:${escapeIcsText(details.title)}`,
    `DESCRIPTION:${escapeIcsText(details.description)}`,
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    `TRIGGER:-PT${Math.max(1, Math.round(reminder))}M`,
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(details.title)}`,
    'END:VALARM',
    'END:VEVENT',
  ]
  return lines.map(foldIcsLine).join('\r\n')
}

export function buildIcsCalendar(
  leads: Lead[],
  opts: CalendarEventOptions = {},
): string {
  const events = leads
    .map((lead) => buildVEvent(lead, opts))
    .filter((ev): ev is string => Boolean(ev))

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ResortDesk CRM//Follow-ups//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:ResortDesk Follow-ups',
    ...events,
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

function triggerDownload(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function safeSlug(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'lead'
  )
}

export function downloadLeadIcs(
  lead: Lead,
  opts: CalendarEventOptions = {},
): boolean {
  if (!buildEventDetails(lead)) return false
  const ics = buildIcsCalendar([lead], opts)
  const slug = safeSlug(lead.name || lead.phone)
  triggerDownload(ics, `resortdesk-followup-${slug}.ics`)
  return true
}

export function downloadFollowUpsIcs(
  leads: Lead[],
  filename = 'resortdesk-followups.ics',
  opts: CalendarEventOptions = {},
): number {
  const eligible = leads.filter((l) => Boolean(buildEventDetails(l)))
  if (eligible.length === 0) return 0
  const ics = buildIcsCalendar(eligible, opts)
  triggerDownload(ics, filename)
  return eligible.length
}

export function googleCalendarUrl(
  lead: Lead,
  opts: CalendarEventOptions = {},
): string | null {
  const details = buildEventDetails(lead)
  if (!details) return null
  const end = addMinutes(details.start, opts.durationMinutes ?? DEFAULT_DURATION_MINUTES)
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: details.title,
    dates: `${toIcsUtcStamp(details.start)}/${toIcsUtcStamp(end)}`,
    details: details.description,
  })
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

export function outlookCalendarUrl(
  lead: Lead,
  opts: CalendarEventOptions = {},
): string | null {
  const details = buildEventDetails(lead)
  if (!details) return null
  const end = addMinutes(details.start, opts.durationMinutes ?? DEFAULT_DURATION_MINUTES)
  const params = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: details.title,
    startdt: details.start.toISOString(),
    enddt: end.toISOString(),
    body: details.description,
  })
  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`
}
