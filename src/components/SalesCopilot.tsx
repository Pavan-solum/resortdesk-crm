import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { format, parseISO } from 'date-fns'
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Maximize2,
  MessageCircle,
  Minimize2,
  Phone,
  RotateCcw,
  Send,
  Sparkles,
  Sun,
  TrendingUp,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react'
import { buildMorningBriefing, handleUserMessage } from '../chatbot/engine'
import type {
  BotContext,
  ChatMessage,
  CopilotAction,
  LeadDraft,
  WhatsAppDraft,
} from '../chatbot/types'
import type { LeadsApi } from '../hooks/useLeads'
import type { Lead, TeamMember } from '../types'
import { SOURCE_LABELS, STATUS_LABELS } from '../types'
import { downloadLeadIcs } from '../utils/calendar'
import { followUpLabel, isOverdue, snoozeTomorrowMorning } from '../utils/dates'
import { formatPhone, normalizePhone, telLink, whatsappLink } from '../utils/phone'
import { PURPOSE_OPTIONS, visitSummary } from '../utils/visit'

interface SalesCopilotProps {
  api: LeadsApi
  team: TeamMember[]
  currentUserId: string
  currentUserName: string
  canWriteLeads: boolean
  canReadInsights: boolean
  canReadUsers: boolean
  onOpenLead: (id: string) => void
  onToast: (message: string) => void
}

interface QuickPrompt {
  label: string
  prompt: string
  icon: typeof Sun
}

function uid(): string {
  return `msg-${Math.random().toString(36).slice(2, 9)}`
}

function formatMsgTime(iso: string): string {
  try {
    return format(parseISO(iso), 'h:mm a')
  } catch {
    return ''
  }
}

/** Safe inline formatter for **bold**, *italic*, and `code` (no HTML injection). */
function renderInline(line: string, keyPrefix: string) {
  const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g)
  return tokens.map((tok, i) => {
    const key = `${keyPrefix}-${i}`
    if (tok.startsWith('**') && tok.endsWith('**')) {
      return <strong key={key}>{tok.slice(2, -2)}</strong>
    }
    if (tok.startsWith('*') && tok.endsWith('*')) {
      return <em key={key}>{tok.slice(1, -1)}</em>
    }
    if (tok.startsWith('`') && tok.endsWith('`')) {
      return <code key={key}>{tok.slice(1, -1)}</code>
    }
    return <span key={key}>{tok}</span>
  })
}

function FormattedText({ text }: { text: string }) {
  const lines = text.split('\n')
  const blocks: Array<{ kind: 'p' | 'ul'; items: string[] }> = []

  for (const raw of lines) {
    const trimmed = raw.trim()
    if (!trimmed) continue
    if (trimmed.startsWith('• ')) {
      const last = blocks[blocks.length - 1]
      if (last && last.kind === 'ul') last.items.push(trimmed.slice(2))
      else blocks.push({ kind: 'ul', items: [trimmed.slice(2)] })
    } else {
      blocks.push({ kind: 'p', items: [trimmed] })
    }
  }

  return (
    <div className="copilot-text">
      {blocks.map((block, i) =>
        block.kind === 'ul' ? (
          <ul key={i} className="copilot-list">
            {block.items.map((item, j) => (
              <li key={j}>{renderInline(item, `li-${i}-${j}`)}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{renderInline(block.items[0], `p-${i}`)}</p>
        ),
      )}
    </div>
  )
}

function LeadDraftCard({
  draft,
  existingPhones,
  disabled,
  onCreate,
  onDismiss,
}: {
  draft: LeadDraft
  existingPhones: Set<string>
  disabled: boolean
  onCreate: (finalDraft: LeadDraft) => Promise<void>
  onDismiss: () => void
}) {
  const [name, setName] = useState(draft.name)
  const [phone, setPhone] = useState(draft.phone)
  const [visitDate, setVisitDate] = useState(draft.visitDate)
  const [days, setDays] = useState(draft.days?.toString() ?? '')
  const [people, setPeople] = useState(draft.people?.toString() ?? '')
  const [purpose, setPurpose] = useState(draft.purpose)
  const [notes, setNotes] = useState(draft.notes)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const normalizedPhone = normalizePhone(phone)
  const isDuplicate = Boolean(normalizedPhone) && existingPhones.has(normalizedPhone)

  async function submit() {
    if (saving || disabled) return
    setError('')
    setSaving(true)
    try {
      await onCreate({
        ...draft,
        name: name.trim(),
        phone: phone.trim(),
        visitDate: visitDate.trim(),
        days: days ? Number(days) : null,
        people: people ? Number(people) : null,
        purpose: purpose.trim(),
        notes: notes.trim(),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create lead')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="copilot-card copilot-draft-card">
      <div className="copilot-card-head">
        <span className="copilot-card-title">
          <UserPlus size={14} /> Parsed enquiry
        </span>
        {isDuplicate ? (
          <span className="chip overdue">Duplicate phone</span>
        ) : (
          <span className="chip status-booked">{SOURCE_LABELS[draft.source]}</span>
        )}
      </div>

      {draft.detectedFields.length > 0 ? (
        <div className="copilot-detected-row">
          {draft.detectedFields.map((field) => (
            <span key={field} className="copilot-detected-tag">
              <Check size={11} aria-hidden /> {field}
            </span>
          ))}
        </div>
      ) : null}

      {isDuplicate ? (
        <div className="copilot-dup-banner" role="alert">
          <AlertTriangle size={14} aria-hidden />
          <span>{formatPhone(phone)} is already saved. Edit the phone number to add as a new lead.</span>
        </div>
      ) : null}

      <div className="copilot-draft-grid">
        <label className="copilot-field">
          <span>Phone *</span>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} disabled={disabled} />
        </label>
        <label className="copilot-field">
          <span>Name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Guest name"
            disabled={disabled}
          />
        </label>
        <label className="copilot-field">
          <span>Visit date</span>
          <input
            type="date"
            value={visitDate}
            onChange={(e) => setVisitDate(e.target.value)}
            disabled={disabled}
          />
        </label>
        <label className="copilot-field">
          <span>Purpose</span>
          <select value={purpose} onChange={(e) => setPurpose(e.target.value)} disabled={disabled}>
            <option value="">Select…</option>
            {PURPOSE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
        <label className="copilot-field">
          <span>Days</span>
          <input
            type="number"
            min={1}
            value={days}
            onChange={(e) => setDays(e.target.value)}
            placeholder="—"
            disabled={disabled}
          />
        </label>
        <label className="copilot-field">
          <span>Guests</span>
          <input
            type="number"
            min={1}
            value={people}
            onChange={(e) => setPeople(e.target.value)}
            placeholder="—"
            disabled={disabled}
          />
        </label>
      </div>

      <label className="copilot-field">
        <span>Notes</span>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={disabled}
        />
      </label>

      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}

      {!disabled ? (
        <div className="copilot-card-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={saving || isDuplicate || !normalizedPhone}
            onClick={() => void submit()}
          >
            {saving ? 'Creating…' : isDuplicate ? 'Already exists' : 'Create lead'}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onDismiss}>
            Dismiss
          </button>
        </div>
      ) : null}
    </div>
  )
}

function WhatsAppDraftCard({ draft }: { draft: WhatsAppDraft }) {
  const [message, setMessage] = useState(draft.message)
  const [copied, setCopied] = useState(false)

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      /* ignore clipboard denial */
    }
  }

  return (
    <div className="copilot-card copilot-wa-card">
      <div className="copilot-card-head">
        <span className="copilot-card-title copilot-wa-title">
          <MessageCircle size={14} /> {draft.toneLabel}
        </span>
        <span className="chip copilot-wa-phone">{formatPhone(draft.phone)}</span>
      </div>
      <textarea
        className="copilot-wa-textarea"
        rows={4}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        aria-label={`WhatsApp message for ${draft.leadName}`}
      />
      <div className="copilot-wa-foot">
        <span className="copilot-char-count">{message.length} chars</span>
        <div className="copilot-card-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copyMessage()}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <a
            className="btn btn-sm copilot-wa-btn"
            href={whatsappLink(draft.phone, message)}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle size={14} /> Open in WhatsApp
          </a>
        </div>
      </div>
    </div>
  )
}

export function SalesCopilot({
  api,
  team,
  currentUserId,
  currentUserName,
  canWriteLeads,
  canReadInsights,
  canReadUsers,
  onOpenLead,
  onToast,
}: SalesCopilotProps) {
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [busyActionId, setBusyActionId] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const ctx = useMemo<BotContext>(
    () => ({
      leads: api.leads,
      phoneSet: api.phoneSet,
      team,
      currentUserId,
      currentUserName,
      canWriteLeads,
      canReadInsights,
      canReadUsers,
      stats: api.stats,
      insights: api.insights,
    }),
    [
      api.leads,
      api.phoneSet,
      api.stats,
      api.insights,
      team,
      currentUserId,
      currentUserName,
      canWriteLeads,
      canReadInsights,
      canReadUsers,
    ],
  )

  const quickPrompts = useMemo<QuickPrompt[]>(() => {
    const list: QuickPrompt[] = [
      { label: 'Briefing', prompt: 'Morning briefing', icon: Sun },
      { label: 'Overdue', prompt: 'Show overdue leads', icon: AlertTriangle },
      { label: 'Stuck quotes', prompt: 'Stuck in quotation', icon: Clock },
      { label: 'Draft WA', prompt: 'Draft WhatsApp', icon: MessageCircle },
    ]
    if (canReadInsights) {
      list.push(
        { label: 'Workload', prompt: 'Team workload', icon: Users },
        { label: 'Conversion', prompt: 'Conversion & best source', icon: TrendingUp },
      )
    }
    return list
  }, [canReadInsights])

  function seedWelcome() {
    const briefing = buildMorningBriefing(ctx)
    setMessages([
      {
        id: uid(),
        role: 'bot',
        createdAt: new Date().toISOString(),
        ...briefing,
        actionState: briefing.action ? 'pending' : undefined,
      },
    ])
  }

  useEffect(() => {
    if (!open) return
    window.setTimeout(() => inputRef.current?.focus(), 60)
  }, [open])

  function openCopilot() {
    if (messages.length === 0) {
      seedWelcome()
    }
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    // Keep the initial Morning Briefing anchored at the top so KPI tiles stay visible.
    if (messages.length <= 1 && !thinking) return
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, thinking, open])

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  // Auto-grow composer textarea smoothly when pasting multi-line texts
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`
  }, [input])

  function sendText(raw: string) {
    const trimmed = raw.trim()
    if (!trimmed || thinking) return
    const userMsg: ChatMessage = {
      id: uid(),
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, userMsg])
    setInput('')
    setThinking(true)

    window.setTimeout(() => {
      const reply = handleUserMessage(trimmed, ctx)
      const botMsg: ChatMessage = {
        id: uid(),
        role: 'bot',
        createdAt: new Date().toISOString(),
        ...reply,
        actionState: reply.action || reply.leadDraft ? 'pending' : undefined,
      }
      setMessages((prev) => [...prev, botMsg])
      setThinking(false)
    }, 170)
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    sendText(input)
  }

  function updateMessage(id: string, patch: Partial<ChatMessage>) {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)))
  }

  async function executeAction(msgId: string, action: CopilotAction) {
    setBusyActionId(msgId)
    try {
      if (action.kind === 'add_note') {
        await api.addNote(action.leadId, action.text)
        updateMessage(msgId, { actionState: 'done', actionMessage: `Note saved on ${action.leadName}.` })
        onToast('Note added via Copilot')
      } else if (action.kind === 'set_status') {
        await api.setStatus(action.leadId, action.status)
        updateMessage(msgId, {
          actionState: 'done',
          actionMessage: `${action.leadName} marked as ${STATUS_LABELS[action.status]}.`,
        })
        onToast(`Marked as ${STATUS_LABELS[action.status]}`)
      } else if (action.kind === 'schedule_followup') {
        await api.scheduleFollowUp(action.leadId, action.followUpAt)
        updateMessage(msgId, {
          actionState: 'done',
          actionMessage: `Follow-up scheduled for ${action.leadName} (${action.label}).`,
        })
        onToast('Follow-up scheduled')
      } else if (action.kind === 'bulk_snooze') {
        const results = await Promise.allSettled(
          action.leadIds.map((leadId) => api.scheduleFollowUp(leadId, action.followUpAt)),
        )
        const succeeded = results.filter((r) => r.status === 'fulfilled').length
        const failed = results.length - succeeded
        if (failed === 0) {
          updateMessage(msgId, {
            actionState: 'done',
            actionMessage: `Rescheduled ${succeeded} lead${succeeded === 1 ? '' : 's'} to ${action.label}.`,
          })
          onToast(`Snoozed ${succeeded} overdue lead${succeeded === 1 ? '' : 's'}`)
        } else {
          updateMessage(msgId, {
            actionState: 'error',
            actionMessage: `Rescheduled ${succeeded} of ${results.length} leads (${failed} failed).`,
          })
          onToast(`Snoozed ${succeeded}/${results.length} leads`)
        }
      } else if (action.kind === 'assign_lead') {
        await api.assignLead(action.leadId, action.assigneeId)
        updateMessage(msgId, {
          actionState: 'done',
          actionMessage: `Assigned ${action.leadName} to ${action.assigneeName}.`,
        })
        onToast(`Assigned to ${action.assigneeName}`)
      }
    } catch (err) {
      updateMessage(msgId, {
        actionState: 'error',
        actionMessage: err instanceof Error ? err.message : 'Action failed.',
      })
    } finally {
      setBusyActionId(null)
    }
  }

  async function createLeadFromDraft(msgId: string, draft: LeadDraft) {
    const created = await api.addEnquiry({
      phone: draft.phone,
      name: draft.name,
      notes: draft.notes,
      visitDate: draft.visitDate,
      purpose: draft.purpose,
      days: draft.days,
      people: draft.people,
      source: draft.source,
    })
    updateMessage(msgId, {
      actionState: 'done',
      actionMessage: `Created lead for ${created.name.trim() || formatPhone(created.phone)}.`,
      leads: [created],
    })
    onToast('Enquiry created from pasted message')
  }

  async function quickSnoozeLead(lead: Lead) {
    try {
      await api.scheduleFollowUp(lead.id, snoozeTomorrowMorning(10))
      onToast(`Snoozed ${lead.name.trim() || lead.phone} to tomorrow 10 AM`)
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not snooze lead')
    }
  }

  return (
    <>
      <button
        type="button"
        className="copilot-launcher"
        onClick={openCopilot}
        aria-label="Open Sales Copilot"
        data-testid="copilot-launcher"
      >
        <span className="copilot-launcher-icon" aria-hidden>
          <Sparkles size={17} />
        </span>
        <span className="copilot-launcher-label">Copilot</span>
        {api.overdue.length > 0 ? (
          <span className="copilot-launcher-badge">{api.overdue.length}</span>
        ) : null}
      </button>

      {open ? (
        <div className="copilot-backdrop" onClick={() => setOpen(false)} role="presentation">
          <aside
            className={`copilot-drawer${expanded ? ' expanded' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-label="Sales Copilot"
            data-testid="copilot-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="copilot-head">
              <div className="copilot-head-title">
                <span className="copilot-avatar" aria-hidden>
                  <Sparkles size={17} />
                </span>
                <div>
                  <div className="copilot-head-row">
                    <h2>Sales Copilot</h2>
                    <span className="copilot-status-pill">
                      <i aria-hidden /> Ready
                    </span>
                  </div>
                  <p>Role-scoped assistant · instant &amp; private</p>
                </div>
              </div>
              <div className="copilot-head-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm copilot-expand-btn"
                  onClick={() => setExpanded((v) => !v)}
                  title={expanded ? 'Compact view' : 'Expand view'}
                  aria-label={expanded ? 'Compact view' : 'Expand view'}
                >
                  {expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  onClick={seedWelcome}
                  title="Refresh briefing & reset chat"
                  aria-label="Reset chat"
                >
                  <RotateCcw size={15} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  onClick={() => setOpen(false)}
                  aria-label="Close Copilot"
                >
                  <X size={18} />
                </button>
              </div>
            </header>

            <div className="copilot-chips" role="list" aria-label="Quick prompts">
              {quickPrompts.map(({ label, prompt, icon: Icon }) => (
                <button
                  key={prompt}
                  type="button"
                  className="copilot-chip"
                  onClick={() => sendText(prompt)}
                >
                  <Icon size={13} aria-hidden />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="copilot-messages">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`copilot-row ${msg.role}`}
                  data-testid={`copilot-msg-${msg.role}`}
                >
                  {msg.role === 'bot' ? (
                    <span className="copilot-msg-avatar" aria-hidden>
                      <Sparkles size={13} />
                    </span>
                  ) : null}

                  <div className="copilot-bubble-col">
                    <div className={`copilot-msg ${msg.role}`}>
                      {msg.briefingStats && msg.briefingStats.length > 0 ? (
                        <div className="copilot-kpi-grid" aria-label="Daily briefing summary">
                          {msg.briefingStats.map((stat) => (
                            <button
                              key={stat.label}
                              type="button"
                              className={`copilot-kpi tone-${stat.tone}`}
                              onClick={() => sendText(stat.prompt)}
                            >
                              <strong>{stat.value}</strong>
                              <span>{stat.label}</span>
                            </button>
                          ))}
                        </div>
                      ) : null}

                      <FormattedText text={msg.text} />

                      {msg.insight ? (
                        <div className="copilot-card copilot-insight">
                          <div className="copilot-card-head">
                            <span className="copilot-card-title">
                              <TrendingUp size={14} /> {msg.insight.title}
                            </span>
                            {msg.insight.subtitle ? (
                              <span className="copilot-insight-sub">{msg.insight.subtitle}</span>
                            ) : null}
                          </div>
                          <div className="copilot-bars">
                            {msg.insight.metrics.map((metric) => (
                              <div key={metric.label} className="copilot-bar-row">
                                <div className="copilot-bar-label">
                                  <strong>{metric.label}</strong>
                                  <span>{metric.value}</span>
                                </div>
                                <div className="bar-track copilot-bar-track">
                                  <div
                                    className={`bar-fill copilot-fill-${metric.tone ?? 'teal'}`}
                                    style={{ width: `${Math.max(5, metric.percent ?? 0)}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {msg.leads && msg.leads.length > 0 ? (
                        <div className="copilot-lead-list">
                          {msg.leads.map((lead) => {
                            const overdue = isOverdue(lead.followUpAt)
                            const assignee = team.find((m) => m.id === lead.assigneeId)
                            return (
                              <div
                                key={lead.id}
                                className={`copilot-lead-item status-stripe-${lead.status}${overdue ? ' is-overdue' : ''}`}
                              >
                                <button
                                  type="button"
                                  className="copilot-lead-open"
                                  onClick={() => {
                                    setOpen(false)
                                    onOpenLead(lead.id)
                                  }}
                                >
                                  <div className="copilot-lead-top">
                                    <strong>{lead.name.trim() || 'Unnamed enquiry'}</strong>
                                    <span className={`chip status-${lead.status}`}>
                                      {STATUS_LABELS[lead.status]}
                                    </span>
                                    {assignee ? (
                                      <span className="copilot-assignee-pill" title={assignee.name}>
                                        {assignee.initials}
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="copilot-lead-meta">
                                    <span>{formatPhone(lead.phone)}</span>
                                    {lead.followUpAt ? (
                                      <span className={overdue ? 'copilot-overdue' : ''}>
                                        · {followUpLabel(lead.followUpAt)}
                                      </span>
                                    ) : null}
                                  </div>
                                  {visitSummary(lead) ? (
                                    <div className="copilot-lead-visit">{visitSummary(lead)}</div>
                                  ) : null}
                                </button>
                                <div className="copilot-lead-actions">
                                  <a
                                    className="copilot-icon-btn"
                                    href={telLink(lead.phone)}
                                    aria-label={`Call ${lead.name || lead.phone}`}
                                    title="Call"
                                  >
                                    <Phone size={14} />
                                  </a>
                                  <button
                                    type="button"
                                    className="copilot-icon-btn wa"
                                    onClick={() =>
                                      sendText(
                                        `Draft WhatsApp for ${lead.name.trim().split(/\s+/)[0] || lead.phone}`,
                                      )
                                    }
                                    aria-label={`Draft WhatsApp for ${lead.name || lead.phone}`}
                                    title="Draft WhatsApp"
                                  >
                                    <MessageCircle size={14} />
                                  </button>
                                  {lead.followUpAt &&
                                  lead.status !== 'booked' &&
                                  lead.status !== 'lost' ? (
                                    <button
                                      type="button"
                                      className="copilot-icon-btn"
                                      onClick={() => {
                                        if (downloadLeadIcs(lead)) {
                                          onToast(
                                            `Downloaded .ics reminder for ${lead.name.trim() || lead.phone}`,
                                          )
                                        }
                                      }}
                                      aria-label={`Add ${lead.name || lead.phone} to calendar`}
                                      title="Download .ics reminder (15m before)"
                                    >
                                      <CalendarPlus size={14} />
                                    </button>
                                  ) : null}
                                  {canWriteLeads &&
                                  lead.status !== 'booked' &&
                                  lead.status !== 'lost' ? (
                                    <button
                                      type="button"
                                      className="copilot-icon-btn"
                                      onClick={() => void quickSnoozeLead(lead)}
                                      aria-label={`Snooze ${lead.name || lead.phone} to tomorrow`}
                                      title="Snooze to tomorrow 10 AM"
                                    >
                                      <Clock size={14} />
                                    </button>
                                  ) : null}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      ) : null}

                      {msg.leadDraft ? (
                        <LeadDraftCard
                          draft={msg.leadDraft}
                          existingPhones={api.phoneSet}
                          disabled={msg.actionState === 'done' || msg.actionState === 'cancelled'}
                          onCreate={(finalDraft) => createLeadFromDraft(msg.id, finalDraft)}
                          onDismiss={() =>
                            updateMessage(msg.id, {
                              actionState: 'cancelled',
                              actionMessage: 'Dismissed.',
                            })
                          }
                        />
                      ) : null}

                      {msg.whatsappDraft ? <WhatsAppDraftCard draft={msg.whatsappDraft} /> : null}

                      {msg.action ? (
                        <div
                          className={`copilot-card copilot-action-card state-${msg.actionState ?? 'pending'}`}
                        >
                          <div className="copilot-action-head">
                            <Zap size={14} aria-hidden />
                            <p className="copilot-action-summary">{msg.action.summary}</p>
                          </div>
                          {msg.actionState === 'pending' ? (
                            <div className="copilot-card-actions">
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                disabled={busyActionId === msg.id}
                                onClick={() => void executeAction(msg.id, msg.action!)}
                              >
                                {busyActionId === msg.id ? 'Applying…' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                disabled={busyActionId === msg.id}
                                onClick={() =>
                                  updateMessage(msg.id, {
                                    actionState: 'cancelled',
                                    actionMessage: 'Cancelled.',
                                  })
                                }
                              >
                                Cancel
                              </button>
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      {msg.actionMessage ? (
                        <div
                          className={`copilot-action-result${msg.actionState === 'error' ? ' error' : ''}${msg.actionState === 'cancelled' ? ' muted' : ''}`}
                        >
                          {msg.actionState === 'done' ? (
                            <CheckCircle2 size={14} aria-hidden />
                          ) : msg.actionState === 'error' ? (
                            <AlertTriangle size={14} aria-hidden />
                          ) : null}
                          <span>{msg.actionMessage}</span>
                        </div>
                      ) : null}

                      {msg.suggestions && msg.suggestions.length > 0 ? (
                        <div className="copilot-inline-suggestions">
                          {msg.suggestions.map((s) => (
                            <button
                              key={s}
                              type="button"
                              className="copilot-suggest-btn"
                              onClick={() => sendText(s)}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <time className="copilot-time" dateTime={msg.createdAt}>
                      {formatMsgTime(msg.createdAt)}
                    </time>
                  </div>
                </div>
              ))}

              {thinking ? (
                <div className="copilot-row bot" aria-live="polite" aria-label="Thinking">
                  <span className="copilot-msg-avatar" aria-hidden>
                    <Sparkles size={13} />
                  </span>
                  <div className="copilot-msg bot copilot-typing">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              ) : null}
              <div ref={endRef} />
            </div>

            <form className="copilot-composer" onSubmit={handleSubmit}>
              <div className="copilot-composer-box">
                <textarea
                  ref={inputRef}
                  rows={1}
                  placeholder="Ask, command, or paste a WhatsApp enquiry…"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      sendText(input)
                    }
                  }}
                  aria-label="Message Sales Copilot"
                  data-testid="copilot-input"
                />
                <button
                  type="submit"
                  className="copilot-send-btn"
                  disabled={!input.trim() || thinking}
                  aria-label="Send message"
                  data-testid="copilot-send"
                >
                  <Send size={16} />
                </button>
              </div>
              <div className="copilot-composer-hint">
                <span>Paste any text with a phone number to create a lead</span>
                <kbd>Enter ↵</kbd>
              </div>
            </form>
          </aside>
        </div>
      ) : null}
    </>
  )
}
