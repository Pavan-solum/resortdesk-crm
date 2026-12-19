import { useEffect, useMemo, useState } from 'react'
import {
  CalendarClock,
  ChartColumn,
  ChevronDown,
  FileSpreadsheet,
  Kanban,
  KeyRound,
  LogOut,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  UserCog,
  Users,
} from 'lucide-react'
import { useAuth } from './auth/AuthContext'
import { canAccessView, canEditLead, ROLE_LABELS } from './auth/permissions'
import type { SafeUser } from './auth/types'
import { AddEnquiryModal } from './components/AddEnquiryModal'
import { AuthScreen } from './components/AuthScreen'
import { ChangePasswordModal } from './components/ChangePasswordModal'
import { ImportView } from './components/ImportView'
import { InsightsView } from './components/InsightsView'
import { LeadCard } from './components/LeadCard'
import { LeadDetail } from './components/LeadDetail'
import { PipelineView } from './components/PipelineView'
import { TeamView } from './components/TeamView'
import { Toast } from './components/Toast'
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
  { id: 'team', label: 'Team', icon: UserCog },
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
  team: {
    title: 'Team & access',
    subtitle: 'Manage user accounts, roles, and permissions.',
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

function AccessDenied({ message }: { message: string }) {
  return (
    <div className="empty-state access-denied">
      <ShieldAlert size={28} aria-hidden />
      <h3>Access restricted</h3>
      <p>{message}</p>
    </div>
  )
}

function Workspace({
  currentUser,
  onToast,
}: {
  currentUser: SafeUser
  onToast: (message: string) => void
}) {
  const { users, can, signOut } = useAuth()
  const api = useLeads(currentUser, users)
  const [view, setView] = useState<ViewId>('today')
  const effectiveView: ViewId = canAccessView(currentUser, view) ? view : 'today'
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<LeadStatus | 'all'>('all')
  const [sourceFilter, setSourceFilter] = useState<LeadSource | 'all'>('all')
  const [mineOnly, setMineOnly] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [showChangePw, setShowChangePw] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  const canViewAllLeads = can('leads:view_all')
  const canCreateLead = can('leads:create')
  const canAssignLead = can('leads:assign')
  const canDeleteLead = can('leads:delete')
  const canResetDemo = can('system:reset_demo')

  const allowedNav = useMemo(
    () => NAV.filter((item) => canAccessView(currentUser, item.id)),
    [currentUser],
  )

  const effectiveMineOnly = canViewAllLeads ? mineOnly : true
  const selected = selectedId ? api.getLead(selectedId) : undefined

  useEffect(() => {
    if (!menuOpen) return
    function onPointerDown(e: PointerEvent) {
      const target = e.target as HTMLElement | null
      if (!target?.closest('.staff-switcher, .topbar-staff-wrap')) {
        setMenuOpen(false)
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  const scopedToday = useMemo(() => {
    const filterMine = (lead: (typeof api.leads)[number]) =>
      !effectiveMineOnly || lead.assigneeId === currentUser.id
    return {
      overdue: api.overdue.filter(filterMine),
      dueToday: api.dueToday.filter(filterMine),
    }
  }, [api.overdue, api.dueToday, effectiveMineOnly, currentUser.id])

  const filteredLeads = useMemo(() => {
    const q = query.trim().toLowerCase()
    return api.leads.filter((lead) => {
      if (effectiveMineOnly && lead.assigneeId !== currentUser.id) return false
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
  }, [api.leads, query, statusFilter, sourceFilter, effectiveMineOnly, currentUser.id])

  const pipelineLeads = useMemo(
    () =>
      effectiveMineOnly
        ? api.leads.filter((l) => l.assigneeId === currentUser.id)
        : api.leads,
    [api.leads, effectiveMineOnly, currentUser.id],
  )

  const myDueCount = api.leads.filter(
    (l) =>
      l.assigneeId === currentUser.id &&
      l.status !== 'booked' &&
      l.status !== 'lost' &&
      (isDueToday(l.followUpAt) || isOverdue(l.followUpAt)),
  ).length

  function openLead(id: string) {
    setSelectedId(id)
  }

  function runSafe(fn: () => void, successMessage?: string) {
    try {
      fn()
      if (successMessage) onToast(successMessage)
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Action could not be completed.')
    }
  }

  function handleSignOut() {
    setMenuOpen(false)
    signOut()
    onToast('Signed out')
  }

  const userMenuContent = (
    <div className="staff-menu" role="menu">
      <div className="account-menu-header">
        <strong>{currentUser.name}</strong>
        <span>{currentUser.email}</span>
        <span className={`chip role-chip role-${currentUser.role}`}>
          {ROLE_LABELS[currentUser.role]}
        </span>
      </div>
      <button
        type="button"
        role="menuitem"
        className="staff-menu-item"
        onClick={() => {
          setMenuOpen(false)
          setShowChangePw(true)
        }}
      >
        <KeyRound size={15} />
        <span>Change password</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className="staff-menu-item menu-danger"
        onClick={handleSignOut}
      >
        <LogOut size={15} />
        <span>Sign out</span>
      </button>
    </div>
  )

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
            {allowedNav.map(({ id, label, icon: Icon }) => (
              <li key={id}>
                <button
                  type="button"
                  className={`nav-btn${effectiveView === id ? ' active' : ''}`}
                  onClick={() => setView(id)}
                >
                  <Icon size={18} />
                  {label}
                  {id === 'today' && (effectiveMineOnly ? myDueCount : api.stats.due) > 0 ? (
                    <span className="badge">{effectiveMineOnly ? myDueCount : api.stats.due}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="sidebar-foot">
          {canCreateLead ? (
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              onClick={() => setShowAdd(true)}
            >
              <Plus size={18} /> Add enquiry
            </button>
          ) : null}

          <div className="staff-switcher">
            <button
              type="button"
              className="staff-chip staff-chip-btn"
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
            >
              <div className="avatar">{currentUser.initials}</div>
              <div className="staff-meta">
                <strong>{currentUser.name}</strong>
                <span>{ROLE_LABELS[currentUser.role]} · {currentUser.title}</span>
              </div>
              <ChevronDown size={16} className="staff-chevron" />
            </button>
            {menuOpen ? userMenuContent : null}
          </div>

          {canViewAllLeads ? (
            <label className="mine-toggle">
              <input
                type="checkbox"
                checked={mineOnly}
                onChange={(e) => setMineOnly(e.target.checked)}
              />
              <span>Show my leads only</span>
            </label>
          ) : null}

          {canResetDemo ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => runSafe(() => api.resetDemo(), 'Demo data restored')}
            >
              <RotateCcw size={14} /> Reset demo data
            </button>
          ) : null}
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
                  aria-label={`Signed in as ${currentUser.name}. Account menu`}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  onClick={() => setMenuOpen((o) => !o)}
                >
                  <span className="avatar avatar-sm">{currentUser.initials}</span>
                  <span className="topbar-staff-name">{currentUser.name.split(' ')[0]}</span>
                  <ChevronDown size={14} className="topbar-staff-chevron" aria-hidden />
                </button>
                {menuOpen ? <div className="topbar-staff-menu-wrap">{userMenuContent}</div> : null}
              </div>
              {canCreateLead ? (
                <button
                  type="button"
                  className="btn btn-primary topbar-cta"
                  onClick={() => setShowAdd(true)}
                >
                  <Plus size={18} />
                  <span className="topbar-cta-label">Add enquiry</span>
                </button>
              ) : null}
            </div>
          </div>
          <div className="topbar-copy">
            <h1>{TITLES[effectiveView].title}</h1>
            <p>{TITLES[effectiveView].subtitle}</p>
          </div>
        </header>

        <main className="content">
          {effectiveView !== 'import' &&
          effectiveView !== 'pipeline' &&
          effectiveView !== 'insights' &&
          effectiveView !== 'team' ? (
            <div className="stats-row">
              <div className="stat-card">
                <span className="stat-label">{canViewAllLeads ? 'Open leads' : 'My open leads'}</span>
                <span className="stat-value">{api.stats.open}</span>
              </div>
              <div className="stat-card accent">
                <span className="stat-label">Follow-ups due</span>
                <span className="stat-value">{effectiveMineOnly ? myDueCount : api.stats.due}</span>
              </div>
              <div className="stat-card success">
                <span className="stat-label">Booked</span>
                <span className="stat-value">{api.stats.booked}</span>
              </div>
            </div>
          ) : null}

          {effectiveView === 'today' ? (
            <>
              {canViewAllLeads ? (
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
              ) : null}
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
                        users={users}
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
                    <p>Add an enquiry or wait for new assignments to fill the board.</p>
                  </div>
                ) : (
                  <div className="lead-list">
                    {scopedToday.dueToday.map((lead, i) => (
                      <LeadCard
                        key={lead.id}
                        lead={lead}
                        users={users}
                        onOpen={openLead}
                        style={{ animationDelay: `${i * 40}ms` }}
                      />
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : null}

          {effectiveView === 'leads' ? (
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
                {canViewAllLeads ? (
                  <label className="mine-toggle inline">
                    <input
                      type="checkbox"
                      checked={mineOnly}
                      onChange={(e) => setMineOnly(e.target.checked)}
                    />
                    <span>Mine</span>
                  </label>
                ) : null}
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
                      users={users}
                      onOpen={openLead}
                      style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {effectiveView === 'pipeline' ? (
            <section className="section">
              {canViewAllLeads ? (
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
              ) : null}
              <PipelineView leads={pipelineLeads} onOpen={openLead} />
            </section>
          ) : null}

          {effectiveView === 'import' ? (
            canAccessView(currentUser, 'import') ? (
              <ImportView
                existingPhones={api.phoneSet}
                onImport={api.importLeads}
                onToast={onToast}
              />
            ) : (
              <AccessDenied message="Only Managers and Admins can bulk import Excel or CSV lead lists." />
            )
          ) : null}

          {effectiveView === 'insights' ? (
            canAccessView(currentUser, 'insights') ? (
              <InsightsView
                leads={api.leads}
                winRate={api.stats.winRate}
                booked={api.stats.booked}
                lost={api.stats.lost}
                bySource={api.insights.bySource}
                byStatus={api.insights.byStatus}
                staffStats={api.insights.staffStats}
              />
            ) : (
              <AccessDenied message="Only Managers and Admins can view team sales insights." />
            )
          ) : null}

          {effectiveView === 'team' ? (
            canAccessView(currentUser, 'team') ? (
              <TeamView
                leads={api.allLeads}
                onReassignUserLeads={(fromId, toId) =>
                  runSafe(() => api.reassignUserLeads(fromId, toId))
                }
                onToast={onToast}
              />
            ) : (
              <AccessDenied message="Only Managers and Admins can access the team directory." />
            )
          ) : null}
        </main>
      </div>

      <nav className="mobile-nav" aria-label="Mobile">
        {allowedNav.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={effectiveView === id ? 'active' : ''}
            onClick={() => setView(id)}
          >
            <Icon size={18} />
            <span className="mobile-nav-label">{label}</span>
          </button>
        ))}
      </nav>

      {canCreateLead ? (
        <button
          type="button"
          className="fab"
          onClick={() => setShowAdd(true)}
          aria-label="Add enquiry"
        >
          <Plus size={18} />
          <span className="fab-label">Add enquiry</span>
        </button>
      ) : null}

      {showAdd ? (
        <AddEnquiryModal
          onClose={() => setShowAdd(false)}
          onSave={(input) => {
            api.addEnquiry(input)
            setShowAdd(false)
            onToast('Enquiry saved')
            setView('today')
          }}
        />
      ) : null}

      {showChangePw ? (
        <ChangePasswordModal
          onClose={() => setShowChangePw(false)}
          onSuccess={() => {
            setShowChangePw(false)
            onToast('Password updated')
          }}
        />
      ) : null}

      {selected ? (
        <LeadDetail
          lead={selected}
          users={users}
          canEdit={canEditLead(currentUser, selected)}
          canAssign={canAssignLead}
          canDelete={canDeleteLead}
          onClose={() => setSelectedId(null)}
          onUpdate={(id, patch) => runSafe(() => api.updateLead(id, patch))}
          onStatus={(id, status) =>
            runSafe(() => api.setStatus(id, status), `Marked as ${STATUS_LABELS[status]}`)
          }
          onNote={(id, text) => runSafe(() => api.addNote(id, text), 'Note added')}
          onSchedule={(id, at) =>
            runSafe(
              () => api.scheduleFollowUp(id, at),
              at ? 'Follow-up scheduled' : 'Follow-up cleared',
            )
          }
          onAssign={(id, assigneeId) =>
            runSafe(() => {
              api.assignLead(id, assigneeId)
              const member = users.find((s) => s.id === assigneeId)
              onToast(`Assigned to ${member?.name ?? 'staff'}`)
            })
          }
          onDelete={(id) =>
            runSafe(() => {
              api.deleteLead(id)
              setSelectedId(null)
              onToast('Lead deleted')
            })
          }
        />
      ) : null}
    </div>
  )
}

export default function App() {
  const { ready, user } = useAuth()
  const [toast, setToast] = useState('')

  if (!ready) {
    return (
      <div className="auth-loading" role="status" aria-live="polite">
        <BrandMark />
        <span>Loading ResortDesk…</span>
      </div>
    )
  }

  return (
    <>
      {user ? (
        <Workspace key={user.id} currentUser={user} onToast={setToast} />
      ) : (
        <AuthScreen onSuccess={setToast} />
      )}
      {toast ? <Toast message={toast} onDone={() => setToast('')} /> : null}
    </>
  )
}
