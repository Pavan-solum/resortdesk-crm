import { useMemo, useState, type FormEvent } from 'react'
import { format, parseISO } from 'date-fns'
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import {
  PERMISSION_LABELS,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  ROLE_ORDER,
  ROLE_PERMISSIONS,
} from '../auth/permissions'
import type { Permission, SafeUser, UserRole } from '../auth/types'
import type { Lead } from '../types'
import { isDueToday, isOverdue } from '../utils/dates'

interface TeamViewProps {
  leads: Lead[]
  onReassignUserLeads: (fromUserId: string, toUserId: string) => void
  onToast: (message: string) => void
}

function generateTempPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  const bytes = new Uint8Array(10)
  crypto.getRandomValues(bytes)
  const core = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')
  return `Rd${core}9!`
}

const ALL_PERMISSIONS = Object.keys(PERMISSION_LABELS) as Permission[]

export function TeamView({ leads, onReassignUserLeads, onToast }: TeamViewProps) {
  const {
    user: currentUser,
    users,
    can,
    createUser,
    updateUserRole,
    setUserActive,
    resetUserPassword,
    deleteUser,
  } = useAuth()

  const canCreate = can('users:create')
  const canManage = can('users:manage')

  const [showCreate, setShowCreate] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [title, setTitle] = useState('')
  const [role, setRole] = useState<UserRole>('agent')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [formError, setFormError] = useState('')
  const [creating, setCreating] = useState(false)

  const [resetTarget, setResetTarget] = useState<SafeUser | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [resetError, setResetError] = useState('')
  const [resetting, setResetting] = useState(false)

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [actionError, setActionError] = useState('')

  const statsByUser = useMemo(() => {
    const map = new Map<string, { total: number; open: number; due: number; booked: number }>()
    for (const member of users) {
      const owned = leads.filter((l) => l.assigneeId === member.id)
      map.set(member.id, {
        total: owned.length,
        open: owned.filter((l) => l.status !== 'booked' && l.status !== 'lost').length,
        due: owned.filter(
          (l) =>
            l.status !== 'booked' &&
            l.status !== 'lost' &&
            (isDueToday(l.followUpAt) || isOverdue(l.followUpAt)),
        ).length,
        booked: owned.filter((l) => l.status === 'booked').length,
      })
    }
    return map
  }, [leads, users])

  const summary = useMemo(() => {
    const active = users.filter((u) => u.active).length
    const admins = users.filter((u) => u.role === 'admin' && u.active).length
    const managers = users.filter((u) => u.role === 'manager' && u.active).length
    return { total: users.length, active, admins, managers }
  }, [users])

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    setCreating(true)
    try {
      const created = await createUser({ name, email, password, role, title })
      setName('')
      setEmail('')
      setTitle('')
      setRole('agent')
      setPassword('')
      setShowCreate(false)
      onToast(`Created ${ROLE_LABELS[created.role].toLowerCase()} account for ${created.name}`)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create user.')
    } finally {
      setCreating(false)
    }
  }

  function handleRoleChange(member: SafeUser, nextRole: UserRole) {
    setActionError('')
    try {
      updateUserRole(member.id, nextRole)
      onToast(`Updated ${member.name} to ${ROLE_LABELS[nextRole]}`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update role.')
    }
  }

  function handleToggleActive(member: SafeUser) {
    setActionError('')
    try {
      setUserActive(member.id, !member.active)
      onToast(`${member.name} ${member.active ? 'deactivated' : 'reactivated'}`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update account status.')
    }
  }

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault()
    if (!resetTarget) return
    setResetError('')
    setResetting(true)
    try {
      await resetUserPassword(resetTarget.id, newPassword)
      onToast(`Password reset for ${resetTarget.name}`)
      setResetTarget(null)
      setNewPassword('')
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Could not reset password.')
    } finally {
      setResetting(false)
    }
  }

  function handleDelete(member: SafeUser) {
    if (!currentUser) return
    setActionError('')
    try {
      const ownedCount = statsByUser.get(member.id)?.total ?? 0
      deleteUser(member.id)
      if (ownedCount > 0) {
        onReassignUserLeads(member.id, currentUser.id)
      }
      setConfirmDeleteId(null)
      onToast(
        ownedCount > 0
          ? `Deleted ${member.name} and reassigned ${ownedCount} lead${ownedCount === 1 ? '' : 's'} to you`
          : `Deleted ${member.name}`,
      )
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete user.')
    }
  }

  return (
    <div className="team-view">
      <div className="stats-row team-stats">
        <div className="stat-card">
          <span className="stat-label">Total users</span>
          <span className="stat-value">{summary.total}</span>
        </div>
        <div className="stat-card success">
          <span className="stat-label">Active</span>
          <span className="stat-value">{summary.active}</span>
        </div>
        <div className="stat-card accent">
          <span className="stat-label">Admins</span>
          <span className="stat-value">{summary.admins}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Managers</span>
          <span className="stat-value">{summary.managers}</span>
        </div>
      </div>

      {actionError ? (
        <p className="error-text" role="alert">
          {actionError}
        </p>
      ) : null}

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Team members</h2>
            <p>
              {canManage
                ? 'Create accounts, assign roles, reset passwords, or deactivate access.'
                : 'Read-only directory — only Admins can create or modify user accounts.'}
            </p>
          </div>
          {canCreate ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setShowCreate((prev) => !prev)
                setFormError('')
              }}
            >
              {showCreate ? <X size={16} /> : <Plus size={16} />}
              {showCreate ? 'Close form' : 'Create user'}
            </button>
          ) : null}
        </div>

        {canCreate && showCreate ? (
          <form className="create-user-form" onSubmit={handleCreateUser}>
            <div className="create-user-grid">
              <div className="field">
                <label htmlFor="cu-name">Full name *</label>
                <input
                  id="cu-name"
                  type="text"
                  placeholder="Rohan Verma"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="cu-email">Email *</label>
                <input
                  id="cu-email"
                  type="email"
                  placeholder="rohan@resortdesk.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="cu-role">Role *</label>
                <select
                  id="cu-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                >
                  {ROLE_ORDER.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="cu-title">Job title</label>
                <input
                  id="cu-title"
                  type="text"
                  placeholder="e.g. Sales executive"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="cu-password">Temporary password *</label>
              <div className="password-create-row">
                <div className="input-icon-wrap" style={{ flex: 1 }}>
                  <input
                    id="cu-password"
                    type={showPass ? 'text' : 'password'}
                    placeholder="Min 8 chars with letter & number"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="input-action-btn"
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPass((v) => !v)}
                  >
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setPassword(generateTempPassword())
                    setShowPass(true)
                  }}
                >
                  <RefreshCw size={14} /> Generate
                </button>
              </div>
            </div>

            <p className="role-hint">
              <ShieldCheck size={14} aria-hidden /> {ROLE_DESCRIPTIONS[role]}
            </p>

            {formError ? (
              <p className="error-text" role="alert">
                {formError}
              </p>
            ) : null}

            <div className="form-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowCreate(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={creating}>
                {creating ? 'Creating…' : 'Create account'}
              </button>
            </div>
          </form>
        ) : null}

        <div className="user-list">
          {users.map((member) => {
            const isSelf = member.id === currentUser?.id
            const counts = statsByUser.get(member.id) ?? { total: 0, open: 0, due: 0, booked: 0 }
            const confirmingDelete = confirmDeleteId === member.id

            return (
              <div
                key={member.id}
                className={`user-row${member.active ? '' : ' inactive'}`}
              >
                <div className="user-row-main">
                  <div className="avatar">{member.initials}</div>
                  <div className="user-row-meta">
                    <div className="user-row-title">
                      <strong>{member.name}</strong>
                      {isSelf ? <span className="chip">You</span> : null}
                      <span className={`chip role-chip role-${member.role}`}>
                        {ROLE_LABELS[member.role]}
                      </span>
                      <span className={`chip ${member.active ? 'status-booked' : 'status-lost'}`}>
                        {member.active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <div className="user-row-sub">
                      <span>{member.email}</span>
                      <span>·</span>
                      <span>{member.title}</span>
                      {member.lastLoginAt ? (
                        <>
                          <span>·</span>
                          <span>Last sign-in {format(parseISO(member.lastLoginAt), 'd MMM, h:mm a')}</span>
                        </>
                      ) : (
                        <>
                          <span>·</span>
                          <span>Never signed in</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="user-row-metrics">
                  <div>
                    <span>Open</span>
                    <strong>{counts.open}</strong>
                  </div>
                  <div>
                    <span>Due</span>
                    <strong>{counts.due}</strong>
                  </div>
                  <div>
                    <span>Booked</span>
                    <strong>{counts.booked}</strong>
                  </div>
                </div>

                {canManage ? (
                  <div className="user-row-actions">
                    <select
                      aria-label={`Role for ${member.name}`}
                      value={member.role}
                      onChange={(e) => handleRoleChange(member, e.target.value as UserRole)}
                      className="role-select"
                    >
                      {ROLE_ORDER.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm btn-icon"
                      title="Reset password"
                      aria-label={`Reset password for ${member.name}`}
                      onClick={() => {
                        setResetTarget(member)
                        setNewPassword('')
                        setResetError('')
                      }}
                    >
                      <KeyRound size={15} />
                    </button>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm btn-icon"
                      disabled={isSelf}
                      title={
                        isSelf
                          ? 'Cannot deactivate yourself'
                          : member.active
                            ? 'Deactivate user'
                            : 'Reactivate user'
                      }
                      aria-label={
                        member.active
                          ? `Deactivate ${member.name}`
                          : `Reactivate ${member.name}`
                      }
                      onClick={() => handleToggleActive(member)}
                    >
                      {member.active ? <UserX size={15} /> : <UserCheck size={15} />}
                    </button>

                    {confirmingDelete ? (
                      <div className="inline-confirm">
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDelete(member)}
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm btn-icon"
                        disabled={isSelf}
                        title={isSelf ? 'Cannot delete yourself' : 'Delete user'}
                        aria-label={`Delete ${member.name}`}
                        onClick={() => setConfirmDeleteId(member.id)}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      </section>

      <section className="panel">
        <h2>Roles &amp; permissions</h2>
        <p>Authorization rules enforced across navigation, views, and lead actions.</p>
        <div className="matrix-wrap">
          <table className="perm-matrix">
            <thead>
              <tr>
                <th>Permission</th>
                {ROLE_ORDER.map((r) => (
                  <th key={r}>
                    <span className={`chip role-chip role-${r}`}>{ROLE_LABELS[r]}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ALL_PERMISSIONS.map((perm) => (
                <tr key={perm}>
                  <td>{PERMISSION_LABELS[perm]}</td>
                  {ROLE_ORDER.map((r) => {
                    const allowed = ROLE_PERMISSIONS[r].includes(perm)
                    return (
                      <td key={r} className="perm-cell">
                        {allowed ? (
                          <span className="perm-yes" aria-label="Allowed">
                            <Check size={15} />
                          </span>
                        ) : (
                          <span className="perm-no" aria-label="Denied">
                            <Minus size={15} />
                          </span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {resetTarget ? (
        <div className="overlay" onClick={() => setResetTarget(null)} role="presentation">
          <div
            className="sheet sheet-compact"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-pw-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-grab" />
            <div className="sheet-head">
              <div>
                <h2 id="reset-pw-title">Reset password</h2>
                <p>Set a new password for {resetTarget.name} ({resetTarget.email}).</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setResetTarget(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <form className="form-grid" onSubmit={handleResetPassword}>
              <div className="field">
                <label htmlFor="reset-new-password">New password</label>
                <div className="password-create-row">
                  <input
                    id="reset-new-password"
                    type="text"
                    placeholder="Min 8 chars with letter & number"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoFocus
                    required
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setNewPassword(generateTempPassword())}
                  >
                    <RefreshCw size={14} /> Generate
                  </button>
                </div>
              </div>
              {resetError ? (
                <p className="error-text" role="alert">
                  {resetError}
                </p>
              ) : null}
              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setResetTarget(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={resetting}>
                  {resetting ? 'Saving…' : 'Update password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
