import { useCallback, useEffect, useMemo, useState } from 'react'
import { SEED_LEADS } from '../data/seed'
import { STAFF } from '../data/staff'
import type { Lead, LeadSource, LeadStatus } from '../types'
import { normalizePhone } from '../utils/phone'
import { isDueToday, isOverdue } from '../utils/dates'
import type { ParsedExcelLead } from '../utils/excel'

const STORAGE_KEY = 'resortdesk.leads.v3'
const LEGACY_KEYS = ['resortdesk.leads.v2', 'resortdesk.leads.v1']
const DEFAULT_STAFF = STAFF[0].id

function migrateLead(raw: Partial<Lead> & { phone: string }): Lead {
  return {
    id: raw.id ?? `ld-${Math.random().toString(36).slice(2, 9)}`,
    phone: normalizePhone(raw.phone),
    name: raw.name ?? '',
    notes: raw.notes ?? '',
    visitDate: raw.visitDate ?? '',
    purpose: raw.purpose ?? '',
    days: typeof raw.days === 'number' ? raw.days : null,
    people: typeof raw.people === 'number' ? raw.people : null,
    source: raw.source ?? 'call',
    status: raw.status ?? 'new',
    assigneeId: raw.assigneeId ?? DEFAULT_STAFF,
    followUpAt: raw.followUpAt ?? null,
    createdAt: raw.createdAt ?? new Date().toISOString(),
    updatedAt: raw.updatedAt ?? new Date().toISOString(),
    history: Array.isArray(raw.history) ? raw.history : [],
  }
}

function loadLeads(): Lead[] {
  try {
    let raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      for (const key of LEGACY_KEYS) {
        raw = localStorage.getItem(key)
        if (raw) break
      }
    }
    if (!raw) return SEED_LEADS
    const parsed = JSON.parse(raw) as Partial<Lead>[]
    if (!Array.isArray(parsed) || parsed.length === 0) return SEED_LEADS
    return parsed
      .filter((l): l is Partial<Lead> & { phone: string } => Boolean(l?.phone))
      .map(migrateLead)
  } catch {
    return SEED_LEADS
  }
}

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`
}

export function useLeads(currentStaffId: string) {
  const [leads, setLeads] = useState<Lead[]>(() => loadLeads())

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(leads))
  }, [leads])

  const phoneSet = useMemo(
    () => new Set(leads.map((l) => normalizePhone(l.phone))),
    [leads],
  )

  const myLeads = useMemo(
    () => leads.filter((l) => l.assigneeId === currentStaffId),
    [leads, currentStaffId],
  )

  const stats = useMemo(() => {
    const open = leads.filter((l) => l.status !== 'booked' && l.status !== 'lost').length
    const due = leads.filter(
      (l) =>
        l.status !== 'booked' &&
        l.status !== 'lost' &&
        (isDueToday(l.followUpAt) || isOverdue(l.followUpAt)),
    ).length
    const booked = leads.filter((l) => l.status === 'booked').length
    const lost = leads.filter((l) => l.status === 'lost').length
    const closed = booked + lost
    const winRate = closed === 0 ? 0 : Math.round((booked / closed) * 100)
    const myDue = myLeads.filter(
      (l) =>
        l.status !== 'booked' &&
        l.status !== 'lost' &&
        (isDueToday(l.followUpAt) || isOverdue(l.followUpAt)),
    ).length
    return { open, due, booked, lost, winRate, myDue }
  }, [leads, myLeads])

  const insights = useMemo(() => {
    const bySource = {
      excel: leads.filter((l) => l.source === 'excel').length,
      call: leads.filter((l) => l.source === 'call').length,
      whatsapp: leads.filter((l) => l.source === 'whatsapp').length,
    }
    const byStatus = {
      new: leads.filter((l) => l.status === 'new').length,
      contacted: leads.filter((l) => l.status === 'contacted').length,
      quotation: leads.filter((l) => l.status === 'quotation').length,
      booked: leads.filter((l) => l.status === 'booked').length,
      lost: leads.filter((l) => l.status === 'lost').length,
    }
    const staffStats = STAFF.map((member) => {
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
    return { bySource, byStatus, staffStats }
  }, [leads])

  const scopeLeads = useCallback(
    (mineOnly: boolean) => (mineOnly ? myLeads : leads),
    [leads, myLeads],
  )

  const dueToday = useMemo(
    () =>
      leads
        .filter((l) => l.status !== 'booked' && l.status !== 'lost' && isDueToday(l.followUpAt))
        .sort((a, b) => (a.followUpAt ?? '').localeCompare(b.followUpAt ?? '')),
    [leads],
  )

  const overdue = useMemo(
    () =>
      leads
        .filter((l) => l.status !== 'booked' && l.status !== 'lost' && isOverdue(l.followUpAt))
        .sort((a, b) => (a.followUpAt ?? '').localeCompare(b.followUpAt ?? '')),
    [leads],
  )

  const addEnquiry = useCallback(
    (input: {
      phone: string
      name?: string
      notes?: string
      visitDate?: string
      purpose?: string
      days?: number | null
      people?: number | null
      source: LeadSource
      assigneeId?: string
    }) => {
      const phone = normalizePhone(input.phone)
      if (!phone) throw new Error('Phone number is required')
      if (phoneSet.has(phone)) throw new Error('A lead with this phone already exists')

      const now = new Date().toISOString()
      const lead: Lead = {
        id: uid('ld'),
        phone,
        name: input.name?.trim() ?? '',
        notes: input.notes?.trim() ?? '',
        visitDate: input.visitDate?.trim() ?? '',
        purpose: input.purpose?.trim() ?? '',
        days: input.days ?? null,
        people: input.people ?? null,
        source: input.source,
        status: 'new',
        assigneeId: input.assigneeId ?? currentStaffId,
        followUpAt: now,
        createdAt: now,
        updatedAt: now,
        history: [],
      }
      setLeads((prev) => [lead, ...prev])
      return lead
    },
    [phoneSet, currentStaffId],
  )

  const importLeads = useCallback(
    (rows: ParsedExcelLead[]) => {
      const now = new Date().toISOString()
      const fresh: Lead[] = rows.map((r) => ({
        id: uid('ld'),
        phone: normalizePhone(r.phone),
        name: r.name,
        notes: r.notes,
        visitDate: r.visitDate,
        purpose: r.purpose,
        days: r.days,
        people: r.people,
        source: 'excel' as const,
        status: 'new' as const,
        assigneeId: currentStaffId,
        followUpAt: now,
        createdAt: now,
        updatedAt: now,
        history: [],
      }))
      setLeads((prev) => [...fresh, ...prev])
      return fresh.length
    },
    [currentStaffId],
  )

  const updateLead = useCallback((id: string, patch: Partial<Lead>) => {
    setLeads((prev) =>
      prev.map((l) =>
        l.id === id
          ? { ...l, ...patch, updatedAt: new Date().toISOString() }
          : l,
      ),
    )
  }, [])

  const setStatus = useCallback((id: string, status: LeadStatus) => {
    setLeads((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l
        const closed = status === 'booked' || status === 'lost'
        return {
          ...l,
          status,
          followUpAt: closed ? null : l.followUpAt,
          updatedAt: new Date().toISOString(),
        }
      }),
    )
  }, [])

  const addNote = useCallback((id: string, text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    setLeads((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l
        return {
          ...l,
          notes: l.notes ? l.notes : trimmed,
          updatedAt: new Date().toISOString(),
          history: [
            {
              id: uid('n'),
              text: trimmed,
              createdAt: new Date().toISOString(),
            },
            ...l.history,
          ],
        }
      }),
    )
  }, [])

  const scheduleFollowUp = useCallback((id: string, followUpAt: string | null) => {
    updateLead(id, { followUpAt })
  }, [updateLead])

  const assignLead = useCallback((id: string, assigneeId: string) => {
    updateLead(id, { assigneeId })
  }, [updateLead])

  const resetDemo = useCallback(() => {
    setLeads(SEED_LEADS)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_LEADS))
  }, [])

  const getLead = useCallback(
    (id: string) => leads.find((l) => l.id === id),
    [leads],
  )

  return {
    leads,
    myLeads,
    phoneSet,
    stats,
    insights,
    dueToday,
    overdue,
    scopeLeads,
    addEnquiry,
    importLeads,
    updateLead,
    setStatus,
    addNote,
    scheduleFollowUp,
    assignLead,
    resetDemo,
    getLead,
  }
}

export type LeadsApi = ReturnType<typeof useLeads>
