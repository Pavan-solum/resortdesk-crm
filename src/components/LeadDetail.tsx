import { useEffect, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { CalendarPlus, ExternalLink, MessageCircle, Phone, X } from 'lucide-react'
import type { Lead, LeadStatus, TeamMember } from '../types'
import { PIPELINE_ORDER, SOURCE_LABELS, STATUS_LABELS, WHATSAPP_TEMPLATES } from '../types'
import { downloadLeadIcs, googleCalendarUrl, outlookCalendarUrl } from '../utils/calendar'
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
  assignees: TeamMember[]
  readOnly?: boolean
  onClose: () => void
  onUpdate: (id: string, patch: Partial<Lead>) => void
  onStatus: (id: string, status: LeadStatus) => void
  onNote: (id: string, text: string) => void
  onSchedule: (id: string, followUpAt: string | null) => void
  onAssign: (id: string, assigneeId: string) => void
}

export function LeadDetail({
  lead,
  assignees,
  readOnly = false,
  onClose,
  onUpdate,
  onStatus,
  onNote,
  onSchedule,
  onAssign,
}: LeadDetailProps) {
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
  const assigneeKnown = assignees.some((member) => member.id === lead.assigneeId)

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

        {readOnly ? (
          <p className="readonly-note" data-testid="lead-readonly">
            You have view-only access to leads. Ask an Admin for the <strong>leads.write</strong>{' '}
            access to update this enquiry.
          </p>
        ) : null}

        {!readOnly ? (
          <div className="field" style={{ marginBottom: '1rem' }}>
            <label>Pipeline status</label>
            <div className="status-row">
              {PIPELINE_ORDER.map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`pill${lead.status === status ? ' active' : ''}`}
                  onClick={() => onStatus(lead.id, status)}
                >
                  {STATUS_LABELS[status]}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="field" style={{ marginBottom: '1rem' }}>
          <label htmlFor="detail-assignee">Assigned to</label>
          <select
            id="detail-assignee"
            value={assigneeKnown ? lead.assigneeId : ''}
            disabled={readOnly}
            onChange={(e) => onAssign(lead.id, e.target.value)}
          >
            {!assigneeKnown ? (
              <option value="" disabled>
                Unassigned
              </option>
            ) : null}
            {assignees.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name} · {member.role}
              </option>
            ))}
          </select>
        </div>

        {!readOnly ? (
        <div className="form-grid" style={{ marginBottom: '1rem' }}>
          <div className="field">
            <label htmlFor="detail-name">Guest name</label>
            <input
              id="detail-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={saveDetails}
              placeholder="Add name"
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
              />
            </div>
            <div className="field">
              <label htmlFor="detail-purpose">Purpose of visit</label>
              <select
                id="detail-purpose"
                value={purpose}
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
            />
          </div>
        </div>
        ) : null}

        {!readOnly ? (
        <>
        <form className="form-grid" onSubmit={saveFollowUp} style={{ marginBottom: '1rem' }}>
          <div className="field">
            <label htmlFor="detail-followup">Next follow-up</label>
            <input
              id="detail-followup"
              type="datetime-local"
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
            />
          </div>
          <div className="snooze-row">
            <button
              type="button"
              className="pill"
              onClick={() => applySnooze(snoozeInHours(2))}
            >
              +2 hours
            </button>
            <button
              type="button"
              className="pill"
              onClick={() => applySnooze(snoozeTomorrowMorning(10))}
            >
              Tomorrow 10 AM
            </button>
            <button
              type="button"
              className="pill"
              onClick={() => applySnooze(snoozeInDays(2))}
            >
              In 2 days
            </button>
          </div>
          <div className="form-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setFollowUp('')
                onSchedule(lead.id, null)
              }}
            >
              Clear
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              Save follow-up
            </button>
          </div>
          {lead.followUpAt ? (
            <div className="cal-export-row">
              <span className="cal-export-label">Add reminder to calendar:</span>
              <div className="cal-export-buttons">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => downloadLeadIcs(lead)}
                >
                  <CalendarPlus size={14} /> .ics (15m alarm)
                </button>
                {googleCalendarUrl(lead) ? (
                  <a
                    className="btn btn-ghost btn-sm"
                    href={googleCalendarUrl(lead)!}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Google <ExternalLink size={12} />
                  </a>
                ) : null}
                {outlookCalendarUrl(lead) ? (
                  <a
                    className="btn btn-ghost btn-sm"
                    href={outlookCalendarUrl(lead)!}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Outlook <ExternalLink size={12} />
                  </a>
                ) : null}
              </div>
            </div>
          ) : null}
        </form>

        <form className="form-grid" onSubmit={saveNote}>
          <div className="field">
            <label htmlFor="detail-note">Conversation note</label>
            <textarea
              id="detail-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What did the guest say?"
            />
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-secondary btn-sm" disabled={!note.trim()}>
              Add note
            </button>
          </div>
        </form>
        </>
        ) : null}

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
      </div>
    </div>
  )
}
