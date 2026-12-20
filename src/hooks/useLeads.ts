import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Lead, LeadNote, LeadSource, LeadStatus, TeamMember } from '../types'
import { isDueToday, isOverdue } from '../utils/dates'
import type { ParsedExcelLead } from '../utils/excel'
import { normalizePhone } from '../utils/phone'

interface LeadNoteRow {
  id: string
  text: string
  author_name: string
  created_at: string
}

interface LeadRow {
  id: string
  phone: string
  name: string
  notes: string
  visit_date: string
  purpose: string
  days: number | null
  people: number | null
  source: LeadSource
  status: LeadStatus
  assignee_id: string | null
  follow_up_at: string | null
  created_at: string
  updated_at: string
  lead_notes?: LeadNoteRow[]
}

function mapNote(row: LeadNoteRow): LeadNote {
  return {
    id: row.id,
    text: row.author_name ? `${row.text} — ${row.author_name}` : row.text,
    createdAt: row.created_at,
  }
}

function mapLead(row: LeadRow): Lead {
  const history = [...(row.lead_notes ?? [])]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(mapNote)
  return {
    id: row.id,
    phone: normalizePhone(row.phone),
    name: row.name,
    notes: row.notes,
    visitDate: row.visit_date,
    purpose: row.purpose,
    days: row.days,
    people: row.people,
    source: row.source,
    status: row.status,
    assigneeId: row.assignee_id ?? '',
    followUpAt: row.follow_up_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    history,
  }
}

function leadPatchToRow(patch: Partial<Lead>): Record<string, unknown> {
  const row: Record<string, unknown> = {}
  if (patch.name !== undefined) row.name = patch.name.trim()
  if (patch.notes !== undefined) row.notes = patch.notes.trim()
  if (patch.visitDate !== undefined) row.visit_date = patch.visitDate.trim()
  if (patch.purpose !== undefined) row.purpose = patch.purpose.trim()
  if (patch.days !== undefined) row.days = patch.days
  if (patch.people !== undefined) row.people = patch.people
  if (patch.source !== undefined) row.source = patch.source
  if (patch.status !== undefined) row.status = patch.status
  if (patch.assigneeId !== undefined) row.assignee_id = patch.assigneeId || null
  if (patch.followUpAt !== undefined) row.follow_up_at = patch.followUpAt
  if (patch.phone !== undefined) row.phone = normalizePhone(patch.phone)
  return row
}

function requireClient() {
  if (!supabase) throw new Error('Supabase is not configured.')
  return supabase
}

const LEAD_SELECT =
  'id, phone, name, notes, visit_date, purpose, days, people, source, status, assignee_id, follow_up_at, created_at, updated_at, lead_notes(id, text, author_name, created_at)'

export function useLeads(currentUserId: string, currentUserName: string, team: TeamMember[]) {
  const [leads, setLeads] = useState<Lead[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    if (!supabase) {
      setLoading(false)
      return
    }
    setLoading(true)
    const { data, error: fetchErr } = await supabase
      .from('leads')
      .select(LEAD_SELECT)
      .order('created_at', { ascending: false })

    if (fetchErr) {
      setError(fetchErr.message)
      setLoading(false)
      return
    }
    setLeads(((data ?? []) as unknown as LeadRow[]).map(mapLead))
    setError(null)
    setLoading(false)
  }, [])

  useEffect(() => {
    void refetch()
  }, [refetch, currentUserId])

  const phoneSet = useMemo(
    () => new Set(leads.map((l) => normalizePhone(l.phone))),
    [leads],
  )

  const myLeads = useMemo(
    () => leads.filter((l) => l.assigneeId === currentUserId),
    [leads, currentUserId],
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
    const staffStats = team.map((member) => {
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
  }, [leads, team])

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
    async (input: {
      phone: string
      name?: string
      notes?: string
      visitDate?: string
      purpose?: string
      days?: number | null
      people?: number | null
      source: LeadSource
      assigneeId?: string
    }): Promise<Lead> => {
      const client = requireClient()
      const phone = normalizePhone(input.phone)
      if (!phone) throw new Error('Phone number is required')

      // Global dedup check via SECURITY DEFINER RPC (safe for scoped agents).
      const { data: exists, error: rpcErr } = await client.rpc('check_phone_exists', {
        p_phone: phone,
      })
      if (!rpcErr && exists) {
        throw new Error('A lead with this phone already exists')
      }

      const now = new Date().toISOString()
      const { data, error: insertErr } = await client
        .from('leads')
        .insert({
          phone,
          name: input.name?.trim() ?? '',
          notes: input.notes?.trim() ?? '',
          visit_date: input.visitDate?.trim() ?? '',
          purpose: input.purpose?.trim() ?? '',
          days: input.days ?? null,
          people: input.people ?? null,
          source: input.source,
          status: 'new',
          assignee_id: input.assigneeId ?? currentUserId,
          follow_up_at: now,
          created_by: currentUserId,
        })
        .select(LEAD_SELECT)
        .single()

      if (insertErr) {
        if (insertErr.code === '23505') {
          throw new Error('A lead with this phone already exists')
        }
        throw new Error(insertErr.message)
      }

      const lead = mapLead(data as unknown as LeadRow)
      setLeads((prev) => [lead, ...prev])
      return lead
    },
    [currentUserId],
  )

  const importLeads = useCallback(
    async (rows: ParsedExcelLead[]): Promise<number> => {
      const client = requireClient()
      const now = new Date().toISOString()
      const payload = rows.map((r) => ({
        phone: normalizePhone(r.phone),
        name: r.name,
        notes: r.notes,
        visit_date: r.visitDate,
        purpose: r.purpose,
        days: r.days,
        people: r.people,
        source: 'excel' as const,
        status: 'new' as const,
        assignee_id: currentUserId,
        follow_up_at: now,
        created_by: currentUserId,
      }))

      const { data, error: insErr } = await client
        .from('leads')
        .upsert(payload, { onConflict: 'phone', ignoreDuplicates: true })
        .select(LEAD_SELECT)

      if (insErr) throw new Error(insErr.message)
      const inserted = ((data ?? []) as unknown as LeadRow[]).map(mapLead)
      if (inserted.length > 0) {
        setLeads((prev) => [...inserted, ...prev])
      }
      return inserted.length
    },
    [currentUserId],
  )

  const updateLead = useCallback(async (id: string, patch: Partial<Lead>) => {
    const client = requireClient()
    const rowPatch = leadPatchToRow(patch)
    const { data, error: updErr } = await client
      .from('leads')
      .update(rowPatch)
      .eq('id', id)
      .select(LEAD_SELECT)
      .single()
    if (updErr) throw new Error(updErr.message)
    const updated = mapLead(data as unknown as LeadRow)
    setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)))
  }, [])

  const setStatus = useCallback(
    async (id: string, status: LeadStatus) => {
      const closed = status === 'booked' || status === 'lost'
      const current = leads.find((l) => l.id === id)
      await updateLead(id, {
        status,
        followUpAt: closed ? null : current?.followUpAt ?? null,
      })
    },
    [leads, updateLead],
  )

  const addNote = useCallback(
    async (id: string, text: string) => {
      const client = requireClient()
      const trimmed = text.trim()
      if (!trimmed) return
      const { data: noteRow, error: noteErr } = await client
        .from('lead_notes')
        .insert({
          lead_id: id,
          author_id: currentUserId,
          author_name: currentUserName,
          text: trimmed,
        })
        .select('id, text, author_name, created_at')
        .single()
      if (noteErr) throw new Error(noteErr.message)

      const note = mapNote(noteRow as LeadNoteRow)
      setLeads((prev) =>
        prev.map((l) =>
          l.id === id
            ? {
                ...l,
                notes: l.notes || trimmed,
                updatedAt: new Date().toISOString(),
                history: [note, ...l.history],
              }
            : l,
        ),
      )
    },
    [currentUserId, currentUserName],
  )

  const scheduleFollowUp = useCallback(
    async (id: string, followUpAt: string | null) => {
      await updateLead(id, { followUpAt })
    },
    [updateLead],
  )

  const assignLead = useCallback(
    async (id: string, assigneeId: string) => {
      await updateLead(id, { assigneeId })
    },
    [updateLead],
  )

  const deleteLead = useCallback(async (id: string) => {
    const client = requireClient()
    const { error: delErr } = await client.from('leads').delete().eq('id', id)
    if (delErr) throw new Error(delErr.message)
    setLeads((prev) => prev.filter((l) => l.id !== id))
  }, [])

  const getLead = useCallback(
    (id: string) => leads.find((l) => l.id === id),
    [leads],
  )

  return {
    leads,
    loading,
    error,
    refetch,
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
    deleteLead,
    getLead,
  }
}

export type LeadsApi = ReturnType<typeof useLeads>
