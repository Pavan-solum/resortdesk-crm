import type { Lead } from '../types'
import { SOURCE_LABELS, STATUS_LABELS } from '../types'

interface StaffStat {
  id: string
  name: string
  initials: string
  role: string
  open: number
  booked: number
  due: number
}

interface InsightsViewProps {
  leads: Lead[]
  winRate: number
  booked: number
  lost: number
  bySource: Record<'excel' | 'call' | 'whatsapp', number>
  byStatus: Record<string, number>
  staffStats: StaffStat[]
}

export function InsightsView({
  winRate,
  booked,
  lost,
  bySource,
  byStatus,
  staffStats,
}: InsightsViewProps) {
  const sourceTotal = bySource.excel + bySource.call + bySource.whatsapp || 1
  const statusTotal =
    Object.values(byStatus).reduce((sum, n) => sum + n, 0) || 1

  return (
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
                <strong>{byStatus[key] ?? 0}</strong>
              </div>
              <div className="bar-track">
                <div
                  className={`bar-fill status-${key}`}
                  style={{ width: `${((byStatus[key] ?? 0) / statusTotal) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel insight-wide">
        <h2>Sales staff</h2>
        <p>Workload and bookings by team member — switch staff from the sidebar.</p>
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
  )
}
