import { useMemo, useState } from 'react'
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  isValid,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns'
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  MessageCircle,
  Phone,
} from 'lucide-react'
import type { Lead, TeamMember } from '../types'
import { STATUS_LABELS } from '../types'
import {
  downloadFollowUpsIcs,
  downloadLeadIcs,
  googleCalendarUrl,
  outlookCalendarUrl,
} from '../utils/calendar'
import { isOverdue } from '../utils/dates'
import { formatPhone, telLink, whatsappLink } from '../utils/phone'
import { visitSummary } from '../utils/visit'

type CalendarFilter = 'all' | 'followups' | 'checkins'

interface CalendarEvent {
  id: string
  kind: 'followup' | 'checkin'
  lead: Lead
  dateKey: string
  timeLabel: string
  overdue: boolean
}

interface CalendarViewProps {
  leads: Lead[]
  team: TeamMember[]
  onOpenLead: (id: string) => void
  onToast: (message: string) => void
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function CalendarView({ leads, team, onOpenLead, onToast }: CalendarViewProps) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [selectedDay, setSelectedDay] = useState(() => new Date())
  const [filter, setFilter] = useState<CalendarFilter>('all')
  const [reminderMinutes, setReminderMinutes] = useState(15)

  const monthKey = format(month, 'yyyy-MM')

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    function push(ev: CalendarEvent) {
      const list = map.get(ev.dateKey)
      if (list) list.push(ev)
      else map.set(ev.dateKey, [ev])
    }

    for (const lead of leads) {
      if (
        (filter === 'all' || filter === 'followups') &&
        lead.followUpAt &&
        lead.status !== 'booked' &&
        lead.status !== 'lost'
      ) {
        const dt = parseISO(lead.followUpAt)
        if (isValid(dt)) {
          push({
            id: `fu-${lead.id}`,
            kind: 'followup',
            lead,
            dateKey: format(dt, 'yyyy-MM-dd'),
            timeLabel: format(dt, 'h:mm a'),
            overdue: isOverdue(lead.followUpAt),
          })
        }
      }

      if ((filter === 'all' || filter === 'checkins') && lead.visitDate) {
        const raw = lead.visitDate.length <= 10 ? `${lead.visitDate}T00:00:00` : lead.visitDate
        const dt = parseISO(raw)
        if (isValid(dt)) {
          push({
            id: `ci-${lead.id}`,
            kind: 'checkin',
            lead,
            dateKey: format(dt, 'yyyy-MM-dd'),
            timeLabel: 'Check-in',
            overdue: false,
          })
        }
      }
    }

    for (const list of map.values()) {
      list.sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === 'followup' ? -1 : 1
        return (a.lead.followUpAt ?? '').localeCompare(b.lead.followUpAt ?? '')
      })
    }
    return map
  }, [leads, filter])

  const gridDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(month), { weekStartsOn: 0 })
    const end = endOfWeek(endOfMonth(month), { weekStartsOn: 0 })
    return eachDayOfInterval({ start, end })
  }, [month])

  const selectedKey = format(selectedDay, 'yyyy-MM-dd')
  const selectedEvents = eventsByDay.get(selectedKey) ?? []

  const monthFollowUpLeads = useMemo(() => {
    const seen = new Set<string>()
    const out: Lead[] = []
    for (const [dateKey, list] of eventsByDay.entries()) {
      if (!dateKey.startsWith(monthKey)) continue
      for (const ev of list) {
        if (ev.kind === 'followup' && !seen.has(ev.lead.id)) {
          seen.add(ev.lead.id)
          out.push(ev.lead)
        }
      }
    }
    return out
  }, [eventsByDay, monthKey])

  function handleExportMonth() {
    const count = downloadFollowUpsIcs(
      monthFollowUpLeads,
      `resortdesk-followups-${monthKey}.ics`,
      { reminderMinutes },
    )
    onToast(
      count > 0
        ? `Exported ${count} follow-up${count === 1 ? '' : 's'} with ${reminderMinutes}m reminder`
        : `No follow-ups scheduled in ${format(month, 'MMMM yyyy')}`,
    )
  }

  return (
    <div className="cal-layout">
      <section className="panel cal-panel">
        <div className="cal-toolbar">
          <div className="cal-nav">
            <button
              type="button"
              className="btn btn-secondary btn-icon btn-sm"
              aria-label="Previous month"
              onClick={() => setMonth((m) => subMonths(m, 1))}
            >
              <ChevronLeft size={16} />
            </button>
            <h2 className="cal-month-title">{format(month, 'MMMM yyyy')}</h2>
            <button
              type="button"
              className="btn btn-secondary btn-icon btn-sm"
              aria-label="Next month"
              onClick={() => setMonth((m) => addMonths(m, 1))}
            >
              <ChevronRight size={16} />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                const now = new Date()
                setMonth(startOfMonth(now))
                setSelectedDay(now)
              }}
            >
              Today
            </button>
          </div>

          <div className="cal-export-controls">
            <select
              aria-label="Default reminder"
              className="cal-reminder-select"
              value={reminderMinutes}
              onChange={(e) => setReminderMinutes(Number(e.target.value))}
            >
              <option value={10}>10m reminder</option>
              <option value={15}>15m reminder</option>
              <option value={30}>30m reminder</option>
              <option value={60}>1h reminder</option>
            </select>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleExportMonth}
              disabled={monthFollowUpLeads.length === 0}
            >
              <Download size={14} /> Export month (.ics)
            </button>
          </div>
        </div>

        <div className="filter-pills" role="tablist" aria-label="Calendar filter">
          {(
            [
              ['all', 'All events'],
              ['followups', 'Follow-ups'],
              ['checkins', 'Check-ins'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`pill${filter === key ? ' active' : ''}`}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="cal-weekdays" aria-hidden>
          {WEEKDAYS.map((day) => (
            <div key={day}>{day}</div>
          ))}
        </div>

        <div className="cal-grid" role="grid" aria-label={format(month, 'MMMM yyyy')}>
          {gridDays.map((day) => {
            const key = format(day, 'yyyy-MM-dd')
            const events = eventsByDay.get(key) ?? []
            const inMonth = isSameMonth(day, month)
            const selected = isSameDay(day, selectedDay)
            const today = isToday(day)
            const hasOverdue = events.some((ev) => ev.overdue)

            return (
              <button
                key={key}
                type="button"
                className={`cal-cell${inMonth ? '' : ' outside'}${selected ? ' selected' : ''}${today ? ' today' : ''}${hasOverdue ? ' has-overdue' : ''}`}
                onClick={() => {
                  setSelectedDay(day)
                  if (!inMonth) setMonth(startOfMonth(day))
                }}
              >
                <span className="cal-day-num">{format(day, 'd')}</span>
                <div className="cal-cell-events">
                  {events.slice(0, 2).map((ev) => (
                    <span
                      key={ev.id}
                      className={`cal-ev-chip ${ev.kind === 'checkin' ? 'checkin' : ev.overdue ? 'overdue' : 'followup'}`}
                    >
                      {ev.lead.name.trim().split(/\s+/)[0] || ev.lead.phone.slice(-4)}
                    </span>
                  ))}
                  {events.length > 2 ? (
                    <span className="cal-more">+{events.length - 2} more</span>
                  ) : null}
                </div>
                {events.length > 0 ? (
                  <div className="cal-dots" aria-hidden>
                    {events.slice(0, 3).map((ev) => (
                      <span
                        key={ev.id}
                        className={`cal-dot ${ev.kind === 'checkin' ? 'checkin' : ev.overdue ? 'overdue' : 'followup'}`}
                      />
                    ))}
                  </div>
                ) : null}
              </button>
            )
          })}
        </div>

        <div className="cal-legend">
          <span>
            <i className="cal-dot overdue" /> Overdue follow-up
          </span>
          <span>
            <i className="cal-dot followup" /> Scheduled follow-up
          </span>
          <span>
            <i className="cal-dot checkin" /> Guest check-in
          </span>
        </div>
      </section>

      <aside className="panel cal-agenda" aria-label={`Events for ${format(selectedDay, 'd MMM yyyy')}`}>
        <div className="cal-agenda-head">
          <div>
            <h2>{isToday(selectedDay) ? 'Today' : format(selectedDay, 'EEEE')}</h2>
            <p>{format(selectedDay, 'd MMMM yyyy')}</p>
          </div>
          <span className="chip">{selectedEvents.length}</span>
        </div>

        {selectedEvents.length === 0 ? (
          <div className="empty-state" style={{ padding: '1.5rem 0.75rem' }}>
            <h3>Nothing scheduled</h3>
            <p style={{ margin: 0 }}>Pick another date or schedule a follow-up from any lead.</p>
          </div>
        ) : (
          <div className="cal-agenda-list">
            {selectedEvents.map((ev) => {
              const assignee = team.find((m) => m.id === ev.lead.assigneeId)
              const gcal = ev.kind === 'followup' ? googleCalendarUrl(ev.lead, { reminderMinutes }) : null
              const outlook = ev.kind === 'followup' ? outlookCalendarUrl(ev.lead, { reminderMinutes }) : null

              return (
                <div key={ev.id} className={`cal-agenda-card ${ev.kind === 'checkin' ? 'checkin' : ev.overdue ? 'overdue' : ''}`}>
                  <div className="cal-agenda-top">
                    <span className={`chip ${ev.kind === 'checkin' ? 'cal-chip-checkin' : ev.overdue ? 'overdue' : 'due'}`}>
                      {ev.kind === 'checkin' ? 'Guest check-in' : ev.timeLabel}
                    </span>
                    <span className={`chip status-${ev.lead.status}`}>
                      {STATUS_LABELS[ev.lead.status]}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="cal-agenda-open"
                    onClick={() => onOpenLead(ev.lead.id)}
                  >
                    <strong>{ev.lead.name.trim() || 'Unnamed enquiry'}</strong>
                    <span>
                      {formatPhone(ev.lead.phone)}
                      {assignee ? ` · ${assignee.name}` : ''}
                    </span>
                    {visitSummary(ev.lead) ? <small>{visitSummary(ev.lead)}</small> : null}
                  </button>

                  <div className="cal-agenda-actions">
                    <a
                      className="btn btn-secondary btn-icon btn-sm"
                      href={telLink(ev.lead.phone)}
                      title="Call"
                      aria-label={`Call ${ev.lead.name || ev.lead.phone}`}
                    >
                      <Phone size={14} />
                    </a>
                    <a
                      className="btn btn-secondary btn-icon btn-sm"
                      href={whatsappLink(ev.lead.phone)}
                      target="_blank"
                      rel="noreferrer"
                      title="WhatsApp"
                      aria-label={`WhatsApp ${ev.lead.name || ev.lead.phone}`}
                    >
                      <MessageCircle size={14} />
                    </a>
                    {ev.kind === 'followup' ? (
                      <>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            if (downloadLeadIcs(ev.lead, { reminderMinutes })) {
                              onToast(`Downloaded .ics reminder (${reminderMinutes}m before)`)
                            }
                          }}
                        >
                          <CalendarPlus size={14} /> .ics
                        </button>
                        {gcal ? (
                          <a
                            className="btn btn-ghost btn-sm"
                            href={gcal}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Google <ExternalLink size={12} />
                          </a>
                        ) : null}
                        {outlook ? (
                          <a
                            className="btn btn-ghost btn-sm"
                            href={outlook}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Outlook <ExternalLink size={12} />
                          </a>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </aside>
    </div>
  )
}
