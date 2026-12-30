import { useMemo, useState } from 'react'
import { format, parse, isValid } from 'date-fns'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import type { Lead, TeamMember } from '../types'
import { SOURCE_LABELS, STATUS_LABELS } from '../types'
import {
  computeInsightMetrics,
  filterLeadsByInsightRange,
  formatInsightRangeLabel,
  isCurrentInsightPeriod,
  shiftInsightAnchor,
  type InsightRangeMode,
} from '../utils/insights'

interface InsightsViewProps {
  leads: Lead[]
  team: TeamMember[]
}

const RANGE_OPTIONS: { id: InsightRangeMode; label: string }[] = [
  { id: 'all', label: 'All time' },
  { id: 'day', label: 'Date' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
]

const CURRENT_PERIOD_LABEL: Record<Exclude<InsightRangeMode, 'all'>, string> = {
  day: 'Today',
  week: 'This week',
  month: 'This month',
}

export function InsightsView({ leads, team }: InsightsViewProps) {
  const [mode, setMode] = useState<InsightRangeMode>('all')
  const [anchor, setAnchor] = useState<Date>(() => new Date())

  const filteredLeads = useMemo(
    () => filterLeadsByInsightRange(leads, mode, anchor),
    [leads, mode, anchor],
  )

  const metrics = useMemo(
    () => computeInsightMetrics(filteredLeads, team),
    [filteredLeads, team],
  )

  const { total, open, booked, lost, winRate, bySource, byStatus, staffStats } = metrics
  const sourceTotal = bySource.excel + bySource.call + bySource.whatsapp || 1
  const statusTotal = Object.values(byStatus).reduce((sum, n) => sum + n, 0) || 1
  const rangeLabel = formatInsightRangeLabel(mode, anchor)
  const isCurrent = isCurrentInsightPeriod(mode, anchor)

  function handleDateInput(value: string) {
    if (!value) return
    const parsed =
      mode === 'month'
        ? parse(`${value}-01`, 'yyyy-MM-dd', new Date())
        : parse(value, 'yyyy-MM-dd', new Date())
    if (isValid(parsed)) setAnchor(parsed)
  }

  return (
    <div className="insights-wrap">
      <section className="panel insights-filter-bar" aria-label="Insights date range filter">
        <div className="insights-filter-top">
          <div className="filter-pills" role="tablist" aria-label="Filter period">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={mode === opt.id}
                className={`pill${mode === opt.id ? ' active' : ''}`}
                onClick={() => setMode(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {mode !== 'all' ? (
            <div className="insights-date-nav">
              <button
                type="button"
                className="btn btn-secondary btn-icon btn-sm"
                aria-label={`Previous ${mode}`}
                onClick={() => setAnchor((d) => shiftInsightAnchor(mode, d, -1))}
              >
                <ChevronLeft size={16} />
              </button>

              {mode === 'month' ? (
                <input
                  type="month"
                  className="insights-date-input"
                  aria-label="Select month"
                  value={format(anchor, 'yyyy-MM')}
                  onChange={(e) => handleDateInput(e.target.value)}
                />
              ) : (
                <input
                  type="date"
                  className="insights-date-input"
                  aria-label={mode === 'week' ? 'Select a date in week' : 'Select date'}
                  value={format(anchor, 'yyyy-MM-dd')}
                  onChange={(e) => handleDateInput(e.target.value)}
                />
              )}

              <button
                type="button"
                className="btn btn-secondary btn-icon btn-sm"
                aria-label={`Next ${mode}`}
                onClick={() => setAnchor((d) => shiftInsightAnchor(mode, d, 1))}
              >
                <ChevronRight size={16} />
              </button>

              {!isCurrent ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setAnchor(new Date())}
                >
                  {CURRENT_PERIOD_LABEL[mode]}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="insights-filter-meta">
          <span className="insights-range-badge">
            <CalendarDays size={14} aria-hidden />
            {rangeLabel}
          </span>
          <span className="insights-range-count">
            {total === 0
              ? 'No enquiries created in this period.'
              : `${total} enquir${total === 1 ? 'y' : 'ies'} · ${open} open · ${booked} booked · ${lost} lost`}
          </span>
        </div>
      </section>

      <div className="insights-grid">
        <section className="panel insight-hero">
          <h2>Booking conversion</h2>
          <p>Closed enquiries that turned into stays.</p>
          <div className="win-rate">
            <span className="win-rate-value">{winRate}%</span>
            <span className="win-rate-meta">
              {booked} booked · {lost} lost
            </span>
          </div>
          <div className="meter" aria-hidden>
            <div className="meter-fill" style={{ width: `${winRate}%` }} />
          </div>
        </section>

        <section className="panel">
          <h2>Lead sources</h2>
          <p>Where enquiries are coming from.</p>
          <div className="bar-list">
            {(Object.keys(bySource) as Array<keyof typeof bySource>).map((key) => (
              <div key={key} className="bar-row">
                <div className="bar-label">
                  <span>{SOURCE_LABELS[key]}</span>
                  <strong>{bySource[key]}</strong>
                </div>
                <div className="bar-track">
                  <div
                    className={`bar-fill source-${key}`}
                    style={{ width: `${(bySource[key] / sourceTotal) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <h2>Pipeline mix</h2>
          <p>Where guests sit in the sales journey.</p>
          <div className="bar-list">
            {Object.entries(STATUS_LABELS).map(([key, label]) => (
              <div key={key} className="bar-row">
                <div className="bar-label">
                  <span>{label}</span>
                  <strong>{byStatus[key as keyof typeof byStatus] ?? 0}</strong>
                </div>
                <div className="bar-track">
                  <div
                    className={`bar-fill status-${key}`}
                    style={{
                      width: `${((byStatus[key as keyof typeof byStatus] ?? 0) / statusTotal) * 100}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel insight-wide">
          <h2>Sales staff</h2>
          <p>Workload and bookings by team member.</p>
          <div className="staff-table">
            {staffStats.map((member) => (
              <div key={member.id} className="staff-row">
                <div className="staff-chip" style={{ border: 0, background: 'var(--teal-mist)' }}>
                  <div className="avatar">{member.initials}</div>
                  <div className="staff-meta">
                    <strong>{member.name}</strong>
                    <span>{member.role}</span>
                  </div>
                </div>
                <div className="staff-metrics">
                  <div>
                    <span>Open</span>
                    <strong>{member.open}</strong>
                  </div>
                  <div>
                    <span>Due</span>
                    <strong>{member.due}</strong>
                  </div>
                  <div>
                    <span>Booked</span>
                    <strong>{member.booked}</strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
