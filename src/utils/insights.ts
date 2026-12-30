import {
  addDays,
  addMonths,
  addWeeks,
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isValid,
  isWithinInterval,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import type { Lead, LeadSource, LeadStatus, TeamMember } from '../types'
import { isDueToday, isOverdue } from './dates'

export type InsightRangeMode = 'all' | 'day' | 'week' | 'month'

export interface InsightStaffStat extends TeamMember {
  open: number
  booked: number
  due: number
}

export interface InsightMetrics {
  total: number
  open: number
  booked: number
  lost: number
  winRate: number
  bySource: Record<LeadSource, number>
  byStatus: Record<LeadStatus, number>
  staffStats: InsightStaffStat[]
}

export function getInsightRange(
  mode: InsightRangeMode,
  anchor: Date,
): { start: Date; end: Date } | null {
  if (mode === 'all') return null
  if (mode === 'day') {
    return { start: startOfDay(anchor), end: endOfDay(anchor) }
  }
  if (mode === 'week') {
    return {
      start: startOfWeek(anchor, { weekStartsOn: 1 }),
      end: endOfWeek(anchor, { weekStartsOn: 1 }),
    }
  }
  return { start: startOfMonth(anchor), end: endOfMonth(anchor) }
}

export function shiftInsightAnchor(
  mode: InsightRangeMode,
  anchor: Date,
  delta: number,
): Date {
  if (mode === 'day') return addDays(anchor, delta)
  if (mode === 'week') return addWeeks(anchor, delta)
  if (mode === 'month') return addMonths(anchor, delta)
  return anchor
}

export function isCurrentInsightPeriod(
  mode: InsightRangeMode,
  anchor: Date,
  now: Date = new Date(),
): boolean {
  if (mode === 'all') return true
  if (mode === 'day') return isSameDay(anchor, now)
  if (mode === 'month') return isSameMonth(anchor, now)
  const range = getInsightRange('week', anchor)
  return range ? isWithinInterval(now, range) : true
}

export function formatInsightRangeLabel(
  mode: InsightRangeMode,
  anchor: Date,
): string {
  if (mode === 'all') return 'All time'
  if (mode === 'day') return format(anchor, 'EEE, d MMM yyyy')
  if (mode === 'week') {
    const start = startOfWeek(anchor, { weekStartsOn: 1 })
    const end = endOfWeek(anchor, { weekStartsOn: 1 })
    if (start.getFullYear() !== end.getFullYear()) {
      return `${format(start, 'd MMM yyyy')} – ${format(end, 'd MMM yyyy')}`
    }
    if (start.getMonth() !== end.getMonth()) {
      return `${format(start, 'd MMM')} – ${format(end, 'd MMM yyyy')}`
    }
    return `${format(start, 'd')}–${format(end, 'd MMM yyyy')}`
  }
  return format(anchor, 'MMMM yyyy')
}

export function filterLeadsByInsightRange(
  leads: Lead[],
  mode: InsightRangeMode,
  anchor: Date,
): Lead[] {
  const range = getInsightRange(mode, anchor)
  if (!range) return leads
  return leads.filter((lead) => {
    const dt = parseISO(lead.createdAt)
    return isValid(dt) && isWithinInterval(dt, range)
  })
}

export function computeInsightMetrics(
  leads: Lead[],
  team: TeamMember[],
): InsightMetrics {
  const bySource: Record<LeadSource, number> = {
    excel: 0,
    call: 0,
    whatsapp: 0,
  }
  const byStatus: Record<LeadStatus, number> = {
    new: 0,
    contacted: 0,
    quotation: 0,
    booked: 0,
    lost: 0,
  }

  let open = 0
  let booked = 0
  let lost = 0

  for (const lead of leads) {
    bySource[lead.source] = (bySource[lead.source] ?? 0) + 1
    byStatus[lead.status] = (byStatus[lead.status] ?? 0) + 1
    if (lead.status === 'booked') booked += 1
    else if (lead.status === 'lost') lost += 1
    else open += 1
  }

  const closed = booked + lost
  const winRate = closed === 0 ? 0 : Math.round((booked / closed) * 100)

  const staffStats: InsightStaffStat[] = team.map((member) => {
    const owned = leads.filter((l) => l.assigneeId === member.id)
    return {
      ...member,
      open: owned.filter((l) => l.status !== 'booked' && l.status !== 'lost').length,
      booked: owned.filter((l) => l.status === 'booked').length,
      due: owned.filter(
        (l) =>
          l.status !== 'booked' &&
          l.status !== 'lost' &&
          (isDueToday(l.followUpAt) || isOverdue(l.followUpAt)),
      ).length,
    }
  })

  return {
    total: leads.length,
    open,
    booked,
    lost,
    winRate,
    bySource,
    byStatus,
    staffStats,
  }
}
