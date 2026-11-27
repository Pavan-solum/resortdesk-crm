import { useEffect, useMemo, useState } from 'react'
import {
  CalendarClock,
  ChartColumn,
  ChevronDown,
  FileSpreadsheet,
  Kanban,
  Plus,
  RotateCcw,
  Search,
  Users,
} from 'lucide-react'
import { AddEnquiryModal } from './components/AddEnquiryModal'
import { ImportView } from './components/ImportView'
import { InsightsView } from './components/InsightsView'
import { LeadCard } from './components/LeadCard'
import { LeadDetail } from './components/LeadDetail'
import { PipelineView } from './components/PipelineView'
import { Toast } from './components/Toast'
import { STAFF, STAFF_STORAGE_KEY } from './data/staff'
import { useLeads } from './hooks/useLeads'
import type { LeadSource, LeadStatus, ViewId } from './types'
import { SOURCE_LABELS, STATUS_LABELS } from './types'
import { isDueToday, isOverdue } from './utils/dates'
import { normalizePhone } from './utils/phone'

const NAV: { id: ViewId; label: string; icon: typeof Users }[] = [
  { id: 'today', label: 'Today', icon: CalendarClock },
  { id: 'leads', label: 'Leads', icon: Users },
  { id: 'pipeline', label: 'Pipeline', icon: Kanban },
  { id: 'import', label: 'Import', icon: FileSpreadsheet },
  { id: 'insights', label: 'Insights', icon: ChartColumn },
]

const TITLES: Record<ViewId, { title: string; subtitle: string }> = {
  today: {
    title: 'Follow-ups today',
    subtitle: 'Call, WhatsApp, note, then schedule the next touch.',
  },
  leads: {
    title: 'Lead register',
    subtitle: 'Every enquiry from Excel, calls, and WhatsApp.',
  },
  pipeline: {
    title: 'Sales pipeline',
    subtitle: 'Track New → Contacted → Quotation → Booked.',
  },
  import: {
    title: 'Excel import',
    subtitle: 'Bring in a list — duplicates are skipped automatically.',
  },
  insights: {
    title: 'Sales insights',
    subtitle: 'Conversion, sources, and staff workload at a glance.',
  },
}

function BrandMark() {
  return (
    <div className="brand-mark" aria-hidden>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path
          d="M4 18c2.2-5.5 4.4-8 8-8s5.8 2.5 8 8"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="12" cy="7" r="2.2" fill="#F0A05A" />
      </svg>
    </div>
  )
}

function loadStaffId(): string {
  try {
    const saved = localStorage.getItem(STAFF_STORAGE_KEY)
    if (saved && STAFF.some((s) => s.id === saved)) return saved
  } catch {
    /* ignore */
  }
  return STAFF[0].id
}

export default function App() {
  const [staffId, setStaffId] = useState(loadStaffId)
  const api = useLeads(staffId)
  const [view, setView] = useState<ViewId>('today')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<LeadStatus | 'all'>('all')
  const [sourceFilter, setSourceFilter] = useState<LeadSource | 'all'>('all')
  const [mineOnly, setMineOnly] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [toast, setToast] = useState('')
  const [staffOpen, setStaffOpen] = useState(false)

  const currentStaff = STAFF.find((s) => s.id === staffId) ?? STAFF[0]
  const selected = selectedId ? api.getLead(selectedId) : undefined

  useEffect(() => {
    localStorage.setItem(STAFF_STORAGE_KEY, staffId)
  }, [staffId])

  useEffect(() => {
    if (!staffOpen) return
    function onPointerDown(e: PointerEvent) {
      const target = e.target as HTMLElement | null
      if (!target?.closest('.staff-switcher, .topbar-staff-wrap')) {
        setStaffOpen(false)
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setStaffOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [staffOpen])

  const scopedToday = useMemo(() => {
    const filterMine = (lead: (typeof api.leads)[number]) =>
      !mineOnly || lead.assigneeId === staffId
    return {
      overdue: api.overdue.filter(filterMine),
      dueToday: api.dueToday.filter(filterMine),
    }
  }, [api.overdue, api.dueToday, mineOnly, staffId])

  const filteredLeads = useMemo(() => {
    const q = query.trim().toLowerCase()
    return api.leads.filter((lead) => {
      if (mineOnly && lead.assigneeId !== staffId) return false
      if (statusFilter !== 'all' && lead.status !== statusFilter) return false
      if (sourceFilter !== 'all' && lead.source !== sourceFilter) return false
      if (!q) return true
      const phone = normalizePhone(lead.phone)
      return (
        lead.name.toLowerCase().includes(q) ||
        phone.includes(q.replace(/\D/g, '')) ||
        lead.notes.toLowerCase().includes(q) ||
        lead.phone.includes(q)
      )
    })
  }, [api.leads, query, statusFilter, sourceFilter, mineOnly, staffId])

  const pipelineLeads = useMemo(
    () => (mineOnly ? api.leads.filter((l) => l.assigneeId === staffId) : api.leads),
    [api.leads, mineOnly, staffId],
  )

  function openLead(id: string) {
    setSelectedId(id)
  }

  function notify(message: string) {
    setToast(message)
  }

  function switchStaff(id: string) {
    setStaffId(id)
    setStaffOpen(false)
    const member = STAFF.find((s) => s.id === id)
    notify(`Signed in as ${member?.name ?? 'staff'}`)
  }

  const myDueCount = api.leads.filter(
    (l) =>
      l.assigneeId === staffId &&
      l.status !== 'booked' &&
      l.status !== 'lost' &&
      (isDueToday(l.followUpAt) || isOverdue(l.followUpAt)),
  ).length

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" onClick={(e) => e.preventDefault()}>
          <BrandMark />
          <div className="brand-text">
            <span className="brand-name">ResortDesk</span>
            <span className="brand-tag">Sales CRM</span>
          </div>
        </a>

        <nav aria-label="Primary">
          <ul className="nav-list">
            {NAV.map(({ id, label, icon: Icon }) => (
              <li key={id}>
                <button
                  type="button"
                  className={`nav-btn${view === id ? ' active' : ''}`}
                  onClick={() => setView(id)}
                >
                  <Icon size={18} />
                  {label}
                  {id === 'today' && (mineOnly ? myDueCount : api.stats.due) > 0 ? (
                    <span className="badge">{mineOnly ? myDueCount : api.stats.due}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="sidebar-foot">
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            onClick={() => setShowAdd(true)}
          >
            <Plus size={18} /> Add enquiry
          </button>

          <div className="staff-switcher">
            <button
              type="button"
              className="staff-chip staff-chip-btn"
              onClick={() => setStaffOpen((o) => !o)}
              aria-expanded={staffOpen}
            >
              <div className="avatar">{currentStaff.initials}</div>
              <div className="staff-meta">
                <strong>{currentStaff.name}</strong>
                <span>{currentStaff.role}</span>
              </div>
              <ChevronDown size={16} className="staff-chevron" />
            </button>
            {staffOpen ? (
              <div className="staff-menu" role="listbox">
                {STAFF.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    className={`staff-menu-item${member.id === staffId ? ' active' : ''}`}
                    onClick={() => switchStaff(member.id)}
                  >
                    <div className="avatar">{member.initials}</div>
                    <div className="staff-meta">
                      <strong>{member.name}</strong>
                      <span>{member.role}</span>
                    </div>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <label className="mine-toggle">
            <input
              type="checkbox"
              checked={mineOnly}
              onChange={(e) => setMineOnly(e.target.checked)}
            />
            <span>Show my leads only</span>
          </label>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              api.resetDemo()
              notify('Demo data restored')
            }}
          >
            <RotateCcw size={14} /> Reset demo data
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-row">
            <div className="mobile-brand">
              <BrandMark />
              <span className="brand-name">ResortDesk</span>
            </div>
            <div className="topbar-actions">
              <div className="topbar-staff-wrap">
                <button
                  type="button"
                  className="btn btn-secondary topbar-staff"
                  aria-label={`Signed in as ${currentStaff.name}. Choose sales staff`}
                  aria-expanded={staffOpen}
                  aria-haspopup="listbox"
                  onClick={() => setStaffOpen((o) => !o)}
                >
                  <span className="avatar avatar-sm">{currentStaff.initials}</span>
                  <span className="topbar-staff-name">{currentStaff.name.split(' ')[0]}</span>
                  <ChevronDown size={14} className="topbar-staff-chevron" aria-hidden />
                </button>
                {staffOpen ? (
                  <div className="staff-menu topbar-staff-menu" role="listbox">
                    <p className="staff-menu-title">Switch sales staff</p>
                    {STAFF.map((member) => (
                      <button
                        key={member.id}
                        type="button"
                        role="option"
                        aria-selected={member.id === staffId}
                        className={`staff-menu-item${member.id === staffId ? ' active' : ''}`}
                        onClick={() => switchStaff(member.id)}
                      >
                        <div className="avatar">{member.initials}</div>
                        <div className="staff-meta">
                          <strong>{member.name}</strong>
                          <span>{member.role}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                className="btn btn-primary topbar-cta"
                onClick={() => setShowAdd(true)}
              >
                <Plus size={18} />
                <span className="topbar-cta-label">Add enquiry</span>
              </button>
            </div>
          </div>
          <div className="topbar-copy">
            <h1>{TITLES[view].title}</h1>
            <p>{TITLES[view].subtitle}</p>
          </div>
        </header>

        <main className="content">
          {view !== 'import' && view !== 'pipeline' && view !== 'insights' ? (
            <div className="stats-row">
              <div className="stat-card">
                <span className="stat-label">Open leads</span>
                <span className="stat-value">{api.stats.open}</span>
              </div>
              <div className="stat-card accent">
                <span className="stat-label">Follow-ups due</span>
                <span className="stat-value">{mineOnly ? myDueCount : api.stats.due}</span>
              </div>
              <div className="stat-card success">
                <span className="stat-label">Booked</span>
                <span className="stat-value">{api.stats.booked}</span>
              </div>
            </div>
          ) : null}

          {view === 'today' ? (
            <>
              <div className="toolbar">
                <label className="mine-toggle inline">
                  <input
                    type="checkbox"
                    checked={mineOnly}
                    onChange={(e) => setMineOnly(e.target.checked)}
                  />
                  <span>My follow-ups only</span>
                </label>
              </div>
              <section className="section">
                <div className="section-head">
                  <h2>Overdue</h2>
                  <span>{scopedToday.overdue.length}</span>
                </div>
                {scopedToday.overdue.length === 0 ? (
                  <div className="empty-state">
                    <h3>Nothing overdue</h3>
                    <p>You are caught up — nice work for the front desk.</p>
                  </div>
                ) : (
                  <div className="lead-list">
                    {scopedToday.overdue.map((lead, i) => (
                      <LeadCard
                        key={lead.id}
                        lead={lead}
                        onOpen={openLead}
                        style={{ animationDelay: `${i * 40}ms` }}
                      />
                    ))}
                  </div>
                )}
              </section>

              <section className="section" style={{ animationDelay: '80ms' }}>
                <div className="section-head">
                  <h2>Due today</h2>
                  <span>{scopedToday.dueToday.length}</span>
                </div>
                {scopedToday.dueToday.length === 0 ? (
                  <div className="empty-state">
                    <h3>No follow-ups today</h3>
                    <p>Add an enquiry or import a list to fill the board.</p>
                  </div>
                ) : (
                  <div className="lead-list">
                    {scopedToday.dueToday.map((lead, i) => (
                      <LeadCard
                        key={lead.id}
                        lead={lead}
                        onOpen={openLead}
                        style={{ animationDelay: `${i * 40}ms` }}
                      />
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : null}

          {view === 'leads' ? (
            <section className="section">
              <div className="toolbar">
                <label className="search">
                  <Search size={16} color="#6b7c7b" />
                  <input
                    type="search"
                    placeholder="Search name, phone, notes…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                <label className="mine-toggle inline">
                  <input
                    type="checkbox"
                    checked={mineOnly}
                    onChange={(e) => setMineOnly(e.target.checked)}
                  />
                  <span>Mine</span>
                </label>
              </div>
              <div className="filter-pills" role="tablist" aria-label="Status filter">
                <button
                  type="button"
                  className={`pill${statusFilter === 'all' ? ' active' : ''}`}
                  onClick={() => setStatusFilter('all')}
                >
                  All status
                </button>
                {(Object.keys(STATUS_LABELS) as LeadStatus[]).map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={`pill${statusFilter === status ? ' active' : ''}`}
                    onClick={() => setStatusFilter(status)}
                  >
                    {STATUS_LABELS[status]}
                  </button>
                ))}
              </div>
              <div className="filter-pills" role="tablist" aria-label="Source filter">
                <button
                  type="button"
                  className={`pill${sourceFilter === 'all' ? ' active' : ''}`}
                  onClick={() => setSourceFilter('all')}
                >
                  All sources
                </button>
                {(Object.keys(SOURCE_LABELS) as LeadSource[]).map((source) => (
                  <button
                    key={source}
                    type="button"
                    className={`pill${sourceFilter === source ? ' active' : ''}`}
                    onClick={() => setSourceFilter(source)}
                  >
                    {SOURCE_LABELS[source]}
                  </button>
                ))}
              </div>

              {filteredLeads.length === 0 ? (
                <div className="empty-state">
                  <h3>No matching leads</h3>
                  <p>Try another search or clear the filters.</p>
                </div>
              ) : (
                <div className="lead-list">
                  {filteredLeads.map((lead, i) => (
                    <LeadCard
                      key={lead.id}
                      lead={lead}
                      onOpen={openLead}
                      style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {view === 'pipeline' ? (
            <section className="section">
              <div className="toolbar">
                <label className="mine-toggle inline">
                  <input
                    type="checkbox"
                    checked={mineOnly}
                    onChange={(e) => setMineOnly(e.target.checked)}
                  />
                  <span>My pipeline only</span>
                </label>
              </div>
              <PipelineView leads={pipelineLeads} onOpen={openLead} />
            </section>
          ) : null}

          {view === 'import' ? (
            <ImportView
              existingPhones={api.phoneSet}
              onImport={api.importLeads}
              onToast={notify}
            />
          ) : null}

          {view === 'insights' ? (
            <InsightsView
              leads={api.leads}
              winRate={api.stats.winRate}
              booked={api.stats.booked}
              lost={api.stats.lost}
              bySource={api.insights.bySource}
              byStatus={api.insights.byStatus}
              staffStats={api.insights.staffStats}
            />
          ) : null}
        </main>
      </div>

      <nav className="mobile-nav" aria-label="Mobile">
        {NAV.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={view === id ? 'active' : ''}
            onClick={() => setView(id)}
          >
            <Icon size={18} />
            <span className="mobile-nav-label">{label}</span>
          </button>
        ))}
      </nav>

      <button type="button" className="fab" onClick={() => setShowAdd(true)} aria-label="Add enquiry">
        <Plus size={18} />
        <span className="fab-label">Add enquiry</span>
      </button>

      {showAdd ? (
        <AddEnquiryModal
          onClose={() => setShowAdd(false)}
          onSave={(input) => {
            api.addEnquiry(input)
            setShowAdd(false)
            notify('Enquiry saved')
            setView('today')
          }}
        />
      ) : null}

      {selected ? (
        <LeadDetail
          lead={selected}
          onClose={() => setSelectedId(null)}
          onUpdate={api.updateLead}
          onStatus={(id, status) => {
            api.setStatus(id, status)
            notify(`Marked as ${STATUS_LABELS[status]}`)
          }}
          onNote={(id, text) => {
            api.addNote(id, text)
            notify('Note added')
          }}
          onSchedule={(id, at) => {
            api.scheduleFollowUp(id, at)
            notify(at ? 'Follow-up scheduled' : 'Follow-up cleared')
          }}
          onAssign={(id, assigneeId) => {
            api.assignLead(id, assigneeId)
            const member = STAFF.find((s) => s.id === assigneeId)
            notify(`Assigned to ${member?.name ?? 'staff'}`)
          }}
        />
      ) : null}

      {toast ? <Toast message={toast} onDone={() => setToast('')} /> : null}
    </div>
  )
}
