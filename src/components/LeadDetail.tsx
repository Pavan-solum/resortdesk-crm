import { useEffect, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { MessageCircle, Phone, Trash2, X } from 'lucide-react'
import type { SafeUser } from '../auth/types'
import { ROLE_LABELS } from '../auth/permissions'
import type { Lead, LeadStatus } from '../types'
import { PIPELINE_ORDER, SOURCE_LABELS, STATUS_LABELS, WHATSAPP_TEMPLATES } from '../types'
import {
  fromDatetimeLocalValue,
  snoozeInDays,
  snoozeInHours,
  snoozeTomorrowMorning,
  toDatetimeLocalValue,
} from '../utils/dates'
import { formatPhone, telLink, whatsappLink } from '../utils/phone'
import { PURPOSE_OPTIONS } from '../utils/visit'

interface LeadDetailProps {
  lead: Lead
  users: SafeUser[]
  canEdit: boolean
  canAssign: boolean
  canDelete: boolean
  onClose: () => void
  onUpdate: (id: string, patch: Partial<Lead>) => void
  onStatus: (id: string, status: LeadStatus) => void
  onNote: (id: string, text: string) => void
  onSchedule: (id: string, followUpAt: string | null) => void
  onAssign: (id: string, assigneeId: string) => void
  onDelete: (id: string) => void
}

export function LeadDetail({
  lead,
  users,
  canEdit,
  canAssign,
  canDelete,
  onClose,
  onUpdate,
  onStatus,
  onNote,
  onSchedule,
  onAssign,
  onDelete,
}: LeadDetailProps) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [note, setNote] = useState('')
  const [followUp, setFollowUp] = useState(toDatetimeLocalValue(lead.followUpAt))
  const [name, setName] = useState(lead.name)
  const [notes, setNotes] = useState(lead.notes)
  const [visitDate, setVisitDate] = useState(lead.visitDate)
  const [purpose, setPurpose] = useState(lead.purpose)
  const [days, setDays] = useState(lead.days?.toString() ?? '')
  const [people, setPeople] = useState(lead.people?.toString() ?? '')
  const [waTemplate, setWaTemplate] = useState<string>(WHATSAPP_TEMPLATES[0].id)

  useEffect(() => {
    setFollowUp(toDatetimeLocalValue(lead.followUpAt))
    setName(lead.name)
    setNotes(lead.notes)
    setVisitDate(lead.visitDate)
    setPurpose(lead.purpose)
    setDays(lead.days?.toString() ?? '')
    setPeople(lead.people?.toString() ?? '')
  }, [lead.id, lead.followUpAt, lead.name, lead.notes, lead.visitDate, lead.purpose, lead.days, lead.people])

  function saveDetails() {
    if (!canEdit) return
    onUpdate(lead.id, {
      name: name.trim(),
      notes: notes.trim(),
      visitDate: visitDate.trim(),
      purpose: purpose.trim(),
      days: days ? Number(days) : null,
      people: people ? Number(people) : null,
    })
  }

  function saveNote(e: React.FormEvent) {
    e.preventDefault()
    if (!note.trim()) return
    onNote(lead.id, note)
    setNote('')
  }

  function saveFollowUp(e: React.FormEvent) {
    e.preventDefault()
    onSchedule(lead.id, fromDatetimeLocalValue(followUp))
  }

  function applySnooze(iso: string) {
    setFollowUp(toDatetimeLocalValue(iso))
    onSchedule(lead.id, iso)
  }

  const templateText =
    WHATSAPP_TEMPLATES.find((t) => t.id === waTemplate)?.text ?? WHATSAPP_TEMPLATES[0].text

  return (
    <div className="overlay" onClick={onClose} role="presentation">
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lead-detail-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-grab" />
        <div className="sheet-head">
          <div className="detail-hero" style={{ border: 0, margin: 0, padding: 0 }}>
            <h2 id="lead-detail-title">{lead.name.trim() || 'Unnamed enquiry'}</h2>
            <div className="phone">{formatPhone(lead.phone)}</div>
            <div className="lead-meta" style={{ marginTop: '0.45rem' }}>
              <span className={`chip status-${lead.status}`}>{STATUS_LABELS[lead.status]}</span>
              <span className="chip">{SOURCE_LABELS[lead.source]}</span>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="quick-actions">
          <a className="btn btn-secondary" href={telLink(lead.phone)}>
            <Phone size={16} /> Call
          </a>
          <a
            className="btn btn-secondary"
            href={whatsappLink(lead.phone, templateText)}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle size={16} /> WhatsApp
          </a>
        </div>

        <div className="field" style={{ marginBottom: '1rem' }}>
          <label htmlFor="wa-template">WhatsApp message template</label>
          <select
            id="wa-template"
            value={waTemplate}
            onChange={(e) => setWaTemplate(e.target.value)}
          >
            {WHATSAPP_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <p className="template-preview">{templateText}</p>
        </div>

        <div className="field" style={{ marginBottom: '1rem' }}>
          <label>Pipeline status</label>
          <div className="status-row">
            {PIPELINE_ORDER.map((status) => (
              <button
                key={status}
                type="button"
                disabled={!canEdit}
                className={`pill${lead.status === status ? ' active' : ''}`}
                onClick={() => onStatus(lead.id, status)}
              >
                {STATUS_LABELS[status]}
              </button>
            ))}
          </div>
        </div>

        <div className="field" style={{ marginBottom: '1rem' }}>
          <label htmlFor="detail-assignee">Assigned sales staff</label>
          {canAssign ? (
            <select
              id="detail-assignee"
              value={lead.assigneeId}
              onChange={(e) => onAssign(lead.id, e.target.value)}
            >
              {users
                .filter((member) => member.active || member.id === lead.assigneeId)
                .map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name} · {ROLE_LABELS[member.role]}
                    {member.active ? '' : ' (Inactive)'}
                  </option>
                ))}
            </select>
          ) : (
            <input
              id="detail-assignee"
              value={users.find((u) => u.id === lead.assigneeId)?.name ?? 'Unassigned'}
              readOnly
              disabled
            />
          )}
        </div>

        <div className="form-grid" style={{ marginBottom: '1rem' }}>
          <div className="field">
            <label htmlFor="detail-name">Guest name</label>
            <input
              id="detail-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={saveDetails}
              placeholder="Add name"
              disabled={!canEdit}
            />
          </div>

          <div className="visit-grid">
            <div className="field">
              <label htmlFor="detail-date">Visit date</label>
              <input
                id="detail-date"
                type="date"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                onBlur={saveDetails}
                disabled={!canEdit}
              />
            </div>
            <div className="field">
              <label htmlFor="detail-purpose">Purpose of visit</label>
              <select
                id="detail-purpose"
                value={purpose}
                disabled={!canEdit}
                onChange={(e) => {
                  setPurpose(e.target.value)
                  onUpdate(lead.id, {
                    name: name.trim(),
                    notes: notes.trim(),
                    visitDate: visitDate.trim(),
                    purpose: e.target.value.trim(),
                    days: days ? Number(days) : null,
                    people: people ? Number(people) : null,
                  })
                }}
              >
                <option value="">Select purpose…</option>
                {PURPOSE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
                {purpose && !PURPOSE_OPTIONS.includes(purpose as (typeof PURPOSE_OPTIONS)[number]) ? (
                  <option value={purpose}>{purpose}</option>
                ) : null}
              </select>
            </div>
            <div className="field">
              <label htmlFor="detail-days">Number of days</label>
              <input
                id="detail-days"
                type="number"
                min={1}
                value={days}
                onChange={(e) => setDays(e.target.value)}
                onBlur={saveDetails}
                placeholder="e.g. 3"
                disabled={!canEdit}
              />
            </div>
            <div className="field">
              <label htmlFor="detail-people">Number of people</label>
              <input
                id="detail-people"
                type="number"
                min={1}
                value={people}
                onChange={(e) => setPeople(e.target.value)}
                onBlur={saveDetails}
                placeholder="e.g. 4"
                disabled={!canEdit}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="detail-notes">Enquiry notes</label>
            <textarea
              id="detail-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={saveDetails}
              placeholder="Room type, meal plan, special requests…"
              disabled={!canEdit}
            />
          </div>
        </div>

        <form className="form-grid" onSubmit={saveFollowUp} style={{ marginBottom: '1rem' }}>
          <div className="field">
            <label htmlFor="detail-followup">Next follow-up</label>
            <input
              id="detail-followup"
              type="datetime-local"
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
              disabled={!canEdit}
            />
          </div>
          <div className="snooze-row">
            <button
              type="button"
              className="pill"
              disabled={!canEdit}
              onClick={() => applySnooze(snoozeInHours(2))}
            >
              +2 hours
            </button>
            <button
              type="button"
              className="pill"
              disabled={!canEdit}
              onClick={() => applySnooze(snoozeTomorrowMorning(10))}
            >
              Tomorrow 10 AM
            </button>
            <button
              type="button"
              className="pill"
              disabled={!canEdit}
              onClick={() => applySnooze(snoozeInDays(2))}
            >
              In 2 days
            </button>
          </div>
          <div className="form-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={!canEdit}
              onClick={() => {
                setFollowUp('')
                onSchedule(lead.id, null)
              }}
            >
              Clear
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={!canEdit}>
              Save follow-up
            </button>
          </div>
        </form>

        <form className="form-grid" onSubmit={saveNote}>
          <div className="field">
            <label htmlFor="detail-note">Conversation note</label>
            <textarea
              id="detail-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What did the guest say?"
              disabled={!canEdit}
            />
          </div>
          <div className="form-actions">
            <button
              type="submit"
              className="btn btn-secondary btn-sm"
              disabled={!canEdit || !note.trim()}
            >
              Add note
            </button>
          </div>
        </form>

        {lead.history.length > 0 ? (
          <div style={{ marginTop: '1.25rem' }}>
            <div className="section-head">
              <h2>History</h2>
              <span>{lead.history.length}</span>
            </div>
            <div className="history">
              {lead.history.map((item) => (
                <div key={item.id} className="history-item">
                  <time dateTime={item.createdAt}>
                    {format(parseISO(item.createdAt), 'd MMM · h:mm a')}
                  </time>
                  <p>{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {canDelete ? (
          <div className="detail-danger-zone">
            {confirmDelete ? (
              <div className="inline-confirm">
                <span>Delete this lead permanently?</span>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => onDelete(lead.id)}
                >
                  Confirm delete
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-sm danger-link"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={14} /> Delete lead
              </button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  )
}
