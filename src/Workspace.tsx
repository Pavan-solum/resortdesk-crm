import { useEffect, useMemo, useState } from 'react'
import {
  CalendarClock,
  CalendarDays,
  ChartColumn,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Kanban,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCog,
  Users,
} from 'lucide-react'
import { RolesView } from './admin/RolesView'
import { UsersView } from './admin/UsersView'
import { useAuth } from './auth/AuthContext'
import { AddEnquiryModal } from './components/AddEnquiryModal'
import { BrandMark } from './components/BrandMark'
import { CalendarView } from './components/CalendarView'
import { ChangePasswordModal } from './components/ChangePasswordModal'
import { ImportView } from './components/ImportView'
import { InsightsView } from './components/InsightsView'
import { LeadCard } from './components/LeadCard'
import { LeadDetail } from './components/LeadDetail'
import { PipelineView } from './components/PipelineView'
import { SalesCopilot } from './components/SalesCopilot'
import { Toast } from './components/Toast'
import { useLeads } from './hooks/useLeads'
import { useUsers } from './hooks/useUsers'
import type { AuthUser } from './lib/authApi'
import type { LeadSource, LeadStatus, TeamMember, ViewId } from './types'
import { SOURCE_LABELS, STATUS_LABELS } from './types'
import { downloadFollowUpsIcs } from './utils/calendar'
import { isDueToday, isOverdue } from './utils/dates'
import { initialsOf } from './utils/people'
import { normalizePhone } from './utils/phone'

const NAV: { id: ViewId; label: string; icon: typeof Users; access: string; admin?: boolean }[] = [
  { id: 'today', label: 'Today', icon: CalendarClock, access: 'leads.read' },
  { id: 'leads', label: 'Leads', icon: Users, access: 'leads.read' },
  { id: 'pipeline', label: 'Pipeline', icon: Kanban, access: 'leads.read' },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays, access: 'leads.read' },
  { id: 'import', label: 'Import', icon: FileSpreadsheet, access: 'leads.import' },
  { id: 'insights', label: 'Insights', icon: ChartColumn, access: 'insights.read' },
  { id: 'users', label: 'Users', icon: UserCog, access: 'users.read', admin: true },
  { id: 'roles', label: 'Roles', icon: ShieldCheck, access: 'roles.read', admin: true },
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
  calendar: {
    title: 'Follow-up calendar',
    subtitle: 'Scheduled follow-ups, guest check-ins, and .ics reminders.',
  },
  import: {
    title: 'Excel import',
    subtitle: 'Bring in a list — duplicates are skipped automatically.',
  },
  insights: {
    title: 'Sales insights',
    subtitle: 'Conversion, sources, and staff workload at a glance.',
  },
  users: {
    title: 'Users',
    subtitle: 'Create accounts, assign roles, and reset passwords.',
  },
  roles: {
    title: 'Roles & access',
    subtitle: 'Decide which parts of the CRM each role can use.',
  },
}

export function Workspace({ user }: { user: AuthUser }) {
  const { can, logout, logoutAll, refreshUser } = useAuth()
  const canReadUsers = can('users.read')
  const { users, refetch: refetchUsers } = useUsers(canReadUsers)

  const team = useMemo<TeamMember[]>(() => {
    const mapped: TeamMember[] = users.map((u) => ({
      id: u.id,
      name: u.name,
      initials: initialsOf(u.name),
      role: u.role?.name ?? 'User',
    }))
    if (!mapped.some((m) => m.id === user.id)) {
      mapped.unshift({
        id: user.id,
        name: user.name,
        initials: initialsOf(user.name),
        role: user.role.name,
      })
    }
    return mapped
  }, [users, user])

  const api = useLeads(user.id, user.name, team)
  const [view, setView] = useState<ViewId>('today')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<LeadStatus | 'all'>('all')
  const [sourceFilter, setSourceFilter] = useState<LeadSource | 'all'>('all')
  const [mineOnly, setMineOnly] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [toast, setToast] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [showPasswordModal, setShowPasswordModal] = useState(false)

  const canWriteLeads = can('leads.write')
  const visibleNav = useMemo(() => NAV.filter((item) => can(item.access)), [can])
  const primaryNav = visibleNav.filter((item) => !item.admin)
  const adminNav = visibleNav.filter((item) => item.admin)

  // If the signed-in role loses access to the current screen, move to the first allowed one.
  useEffect(() => {
    if (visibleNav.length === 0) return
    if (!visibleNav.some((item) => item.id === view)) {
      setView(visibleNav[0].id)
    }
  }, [visibleNav, view])

  const selected = selectedId ? api.getLead(selectedId) : undefined

  useEffect(() => {
    if (!menuOpen) return
    function onPointerDown(e: PointerEvent) {
      const target = e.target as HTMLElement | null
      if (!target?.closest('.user-menu-wrap')) {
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
      !mineOnly || lead.assigneeId === user.id
    return {
      overdue: api.overdue.filter(filterMine),
      dueToday: api.dueToday.filter(filterMine),
    }
  }, [api.overdue, api.dueToday, mineOnly, user.id])

  const filteredLeads = useMemo(() => {
    const q = query.trim().toLowerCase()
    return api.leads.filter((lead) => {
      if (mineOnly && lead.assigneeId !== user.id) return false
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
  }, [api.leads, query, statusFilter, sourceFilter, mineOnly, user.id])

  const pipelineLeads = useMemo(
    () => (mineOnly ? api.leads.filter((l) => l.assigneeId === user.id) : api.leads),
    [api.leads, mineOnly, user.id],
  )

  function openLead(id: string) {
    setSelectedId(id)
  }

  function notify(message: string) {
    setToast(message)
  }

  function handleLogout() {
    setMenuOpen(false)
    void logout()
  }

  function handleLogoutAll() {
    setMenuOpen(false)
    void logoutAll()
  }

  const myDueCount = api.leads.filter(
    (l) =>
      l.assigneeId === user.id &&
      l.status !== 'booked' &&
      l.status !== 'lost' &&
      (isDueToday(l.followUpAt) || isOverdue(l.followUpAt)),
  ).length

  const initials = initialsOf(user.name)
  const showStats = !['import', 'pipeline', 'insights', 'users', 'roles'].includes(view)

  const accountMenu = (variant: 'sidebar' | 'topbar') => {
    const suffix = variant === 'topbar' ? '-top' : ''
    return (
      <>
        <button
          type="button"
          className={variant === 'sidebar' ? 'staff-chip staff-chip-btn' : 'btn btn-secondary topbar-staff'}
          data-testid={`user-menu-button${suffix}`}
          aria-label={`Signed in as ${user.name}. Open account menu`}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={() => setMenuOpen((o) => !o)}
        >
          {variant === 'sidebar' ? (
            <>
              <div className="avatar">{initials}</div>
              <div className="staff-meta">
                <strong data-testid="current-user-name">{user.name}</strong>
                <span data-testid="current-user-role">{user.role.name}</span>
              </div>
              <ChevronDown size={16} className="staff-chevron" />
            </>
          ) : (
            <>
              <span className="avatar avatar-sm">{initials}</span>
              <span className="topbar-staff-name">{user.name.split(' ')[0]}</span>
              <ChevronDown size={14} className="topbar-staff-chevron" aria-hidden />
            </>
          )}
        </button>
        {menuOpen ? (
          <div
            className={variant === 'sidebar' ? 'staff-menu' : 'staff-menu topbar-staff-menu'}
            role="menu"
            data-testid={`user-menu${suffix}`}
          >
            <p className="staff-menu-title">{user.email}</p>
            <button
              type="button"
              role="menuitem"
              className="staff-menu-item"
              data-testid={`change-password-btn${suffix}`}
              onClick={() => {
                setMenuOpen(false)
                setShowPasswordModal(true)
              }}
            >
              <KeyRound size={16} />
              <div className="staff-meta">
                <strong>Change password</strong>
              </div>
            </button>
            <button
              type="button"
              role="menuitem"
              className="staff-menu-item"
              data-testid={`logout-btn${suffix}`}
              onClick={handleLogout}
            >
              <LogOut size={16} />
              <div className="staff-meta">
                <strong>Log out</strong>
              </div>
            </button>
            <button
              type="button"
              role="menuitem"
              className="staff-menu-item"
              data-testid={`logout-all-btn${suffix}`}
              onClick={handleLogoutAll}
            >
              <LogOut size={16} />
              <div className="staff-meta">
                <strong>Log out everywhere</strong>
              </div>
            </button>
          </div>
        ) : null}
      </>
    )
  }

  return (
    <div className="app-shell" data-testid="app-shell">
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
            {primaryNav.map(({ id, label, icon: Icon }) => (
              <li key={id}>
                <button
                  type="button"
                  className={`nav-btn${view === id ? ' active' : ''}`}
                  data-testid={`nav-${id}`}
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

          {adminNav.length > 0 ? (
            <>
              <p className="nav-section-label">Administration</p>
              <ul className="nav-list">
                {adminNav.map(({ id, label, icon: Icon }) => (
                  <li key={id}>
                    <button
                      type="button"
                      className={`nav-btn${view === id ? ' active' : ''}`}
                      data-testid={`nav-${id}`}
                      onClick={() => setView(id)}
                    >
                      <Icon size={18} />
                      {label}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </nav>

        <div className="sidebar-foot">
          {canWriteLeads ? (
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              data-testid="sidebar-add-enquiry"
              onClick={() => setShowAdd(true)}
            >
              <Plus size={18} /> Add enquiry
            </button>
          ) : null}

          <div className="staff-switcher user-menu-wrap">{accountMenu('sidebar')}</div>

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
            disabled={api.loading}
            onClick={() => {
              void api.refetch().then(() => notify('Leads refreshed'))
            }}
          >
            <RefreshCw size={14} className={api.loading ? 'spin' : undefined} /> Refresh leads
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
              <div className="topbar-staff-wrap user-menu-wrap">{accountMenu('topbar')}</div>
              {canWriteLeads ? (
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
            <h1>{TITLES[view].title}</h1>
            <p>{TITLES[view].subtitle}</p>
          </div>
        </header>

        <main className="content">
          {api.error ? (
            <div className="empty-state" role="alert" style={{ marginBottom: '1rem' }}>
              <h3>Could not load leads</h3>
              <p>{api.error}</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void api.refetch()}
              >
                Try again
              </button>
            </div>
          ) : null}
          {showStats ? (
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
                {scopedToday.overdue.length + scopedToday.dueToday.length > 0 ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      const dueLeads = [...scopedToday.overdue, ...scopedToday.dueToday]
                      const count = downloadFollowUpsIcs(dueLeads, 'resortdesk-due-today.ics')
                      notify(`Exported ${count} reminder${count === 1 ? '' : 's'} (.ics)`)
                    }}
                  >
                    <Download size={14} /> Export due (.ics)
                  </button>
                ) : null}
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
                        assignee={team.find((m) => m.id === lead.assigneeId)}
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
                        assignee={team.find((m) => m.id === lead.assigneeId)}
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
                      assignee={team.find((m) => m.id === lead.assigneeId)}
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

          {view === 'calendar' ? (
            <section className="section">
              <div className="toolbar">
                <label className="mine-toggle inline">
                  <input
                    type="checkbox"
                    checked={mineOnly}
                    onChange={(e) => setMineOnly(e.target.checked)}
                  />
                  <span>My calendar only</span>
                </label>
              </div>
              <CalendarView
                leads={pipelineLeads}
                team={team}
                onOpenLead={openLead}
                onToast={notify}
              />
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

          {view === 'users' && can('users.read') ? (
            <UsersView
              currentUserId={user.id}
              notify={notify}
              onChanged={() => {
                void refetchUsers()
                void refreshUser()
              }}
            />
          ) : null}

          {view === 'roles' && can('roles.read') ? (
            <RolesView notify={notify} onRolesChanged={() => void refreshUser()} />
          ) : null}
        </main>
      </div>

      <nav className="mobile-nav" aria-label="Mobile">
        {visibleNav.map(({ id, label, icon: Icon }) => (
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

      {canWriteLeads ? (
        <button type="button" className="fab" onClick={() => setShowAdd(true)} aria-label="Add enquiry">
          <Plus size={18} />
          <span className="fab-label">Add enquiry</span>
        </button>
      ) : null}

      {canWriteLeads && showAdd ? (
        <AddEnquiryModal
          onClose={() => setShowAdd(false)}
          onSave={async (input) => {
            await api.addEnquiry(input)
            setShowAdd(false)
            notify('Enquiry saved')
            setView('today')
          }}
        />
      ) : null}

      {selected ? (
        <LeadDetail
          lead={selected}
          assignees={team}
          readOnly={!canWriteLeads}
          onClose={() => setSelectedId(null)}
          onUpdate={(id, patch) => {
            void api.updateLead(id, patch).catch((err) => {
              notify(err instanceof Error ? err.message : 'Could not update lead')
            })
          }}
          onStatus={(id, status) => {
            void api
              .setStatus(id, status)
              .then(() => notify(`Marked as ${STATUS_LABELS[status]}`))
              .catch((err) => notify(err instanceof Error ? err.message : 'Could not update status'))
          }}
          onNote={(id, text) => {
            void api
              .addNote(id, text)
              .then(() => notify('Note added'))
              .catch((err) => notify(err instanceof Error ? err.message : 'Could not add note'))
          }}
          onSchedule={(id, at) => {
            void api
              .scheduleFollowUp(id, at)
              .then(() => notify(at ? 'Follow-up scheduled' : 'Follow-up cleared'))
              .catch((err) =>
                notify(err instanceof Error ? err.message : 'Could not schedule follow-up'),
              )
          }}
          onAssign={(id, assigneeId) => {
            void api
              .assignLead(id, assigneeId)
              .then(() => {
                const member = team.find((m) => m.id === assigneeId)
                notify(`Assigned to ${member?.name ?? 'team member'}`)
              })
              .catch((err) => notify(err instanceof Error ? err.message : 'Could not assign lead'))
          }}
        />
      ) : null}

      {showPasswordModal ? (
        <ChangePasswordModal
          onClose={() => setShowPasswordModal(false)}
          onDone={(message) => {
            setShowPasswordModal(false)
            notify(message)
          }}
        />
      ) : null}

      {toast ? <Toast message={toast} onDone={() => setToast('')} /> : null}

      {can('leads.read') ? (
        <SalesCopilot
          api={api}
          team={team}
          currentUserId={user.id}
          currentUserName={user.name}
          canWriteLeads={canWriteLeads}
          canReadInsights={can('insights.read')}
          canReadUsers={canReadUsers}
          onOpenLead={openLead}
          onToast={notify}
        />
      ) : null}
    </div>
  )
}
