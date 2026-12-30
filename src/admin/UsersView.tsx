import { Modal } from '../components/Modal'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { KeyRound, Plus, X } from 'lucide-react'
import {
  createUser,
  listRoles,
  listUsers,
  resetUserPassword,
  updateUser,
  type RoleDto,
  type UserDto,
} from '../lib/adminApi'
import { formatDateTime, initialsOf } from '../utils/people'

interface UsersViewProps {
  currentUserId: string
  canWrite: boolean
  onChanged: () => void
  notify: (message: string) => void
}

type ModalState = { mode: 'create' } | { mode: 'reset'; user: UserDto } | null

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

export function UsersView({ currentUserId, canWrite, onChanged, notify }: UsersViewProps) {
  const [users, setUsers] = useState<UserDto[]>([])
  const [roles, setRoles] = useState<RoleDto[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [modal, setModal] = useState<ModalState>(null)
  const [query, setQuery] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [userRows, roleRows] = await Promise.all([listUsers(true), listRoles()])
      setUsers(userRows)
      setRoles(roleRows)
      setLoadError('')
    } catch (err) {
      setLoadError(errorMessage(err, 'Could not load users.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.role?.name ?? '').toLowerCase().includes(q),
    )
  }, [users, query])

  async function applyUpdate(user: UserDto, patch: { roleId?: string; active?: boolean }) {
    setBusyId(user.id)
    try {
      await updateUser(user.id, patch)
      notify(
        patch.active === false
          ? `${user.name} deactivated`
          : patch.active === true
            ? `${user.name} activated`
            : `${user.name} updated`,
      )
      await load()
      onChanged()
    } catch (err) {
      notify(errorMessage(err, 'Could not update the user.'))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="section admin-section" data-testid="users-view">
      <div className="admin-head">
        <div>
          <h2>Users</h2>
          <p>Everyone who can sign in to ResortDesk CRM and what role they have.</p>
        </div>
        <div className="admin-head-actions">
          <label className="search">
            <input
              type="search"
              placeholder="Search users…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search users"
            />
          </label>
          {canWrite ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              data-testid="add-user-btn"
              onClick={() => setModal({ mode: 'create' })}
            >
              <Plus size={16} /> Add account
            </button>
          ) : null}
        </div>
      </div>

      {loading ? (
        <div className="empty-state">
          <h3>Loading users…</h3>
        </div>
      ) : loadError ? (
        <div className="empty-state">
          <h3>Could not load users</h3>
          <p>{loadError}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <h3>No users found</h3>
          <p>Try another search or add a new user.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table" data-testid="users-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last login</th>
                {canWrite ? <th aria-label="Actions" /> : null}
              </tr>
            </thead>
            <tbody>
              {filtered.map((user) => {
                const busy = busyId === user.id
                const isSelf = user.id === currentUserId
                return (
                  <tr key={user.id} data-user-email={user.email} data-testid={`user-row-${user.email}`}>
                    <td data-label="User">
                      <div className="table-person">
                        <div className="avatar avatar-sm">{initialsOf(user.name)}</div>
                        <div className="staff-meta">
                          <strong>
                            {user.name}
                            {isSelf ? <span className="you-tag"> (you)</span> : null}
                          </strong>
                          <span>{user.role?.name ?? 'No role'}</span>
                        </div>
                      </div>
                    </td>
                    <td className="cell-email" data-label="Email">{user.email}</td>
                    <td data-label="Role">
                      {canWrite ? (
                        <select
                          className="table-select"
                          aria-label={`Role for ${user.name}`}
                          data-testid={`user-role-select-${user.email}`}
                          value={user.role?.id ?? ''}
                          disabled={busy}
                          onChange={(e) => void applyUpdate(user, { roleId: e.target.value })}
                        >
                          {roles.map((role) => (
                            <option key={role.id} value={role.id}>
                              {role.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span>{user.role?.name ?? 'No role'}</span>
                      )}
                    </td>
                    <td data-label="Status">
                      <span className={`status-pill ${user.active ? 'is-active' : 'is-inactive'}`}>
                        {user.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="cell-muted" data-label="Last login">{formatDateTime(user.lastLoginAt)}</td>
                    {canWrite ? (
                      <td data-label="Actions">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            data-testid={`user-reset-${user.email}`}
                            onClick={() => setModal({ mode: 'reset', user })}
                          >
                            <KeyRound size={14} /> Reset password
                          </button>
                          <button
                            type="button"
                            className={`btn btn-sm ${user.active ? 'btn-danger' : 'btn-secondary'}`}
                            data-testid={`user-toggle-${user.email}`}
                            disabled={busy}
                            onClick={() => void applyUpdate(user, { active: !user.active })}
                          >
                            {busy ? 'Saving…' : user.active ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {canWrite && modal?.mode === 'create' ? (
        <CreateUserModal
          roles={roles}
          onClose={() => setModal(null)}
          onCreated={async (name) => {
            setModal(null)
            notify(`${name} can now sign in`)
            await load()
            onChanged()
          }}
        />
      ) : null}

      {canWrite && modal?.mode === 'reset' ? (
        <ResetPasswordModal
          user={modal.user}
          onClose={() => setModal(null)}
          onDone={async (message) => {
            setModal(null)
            notify(message)
            await load()
          }}
        />
      ) : null}
    </section>
  )
}

function CreateUserModal({
  roles,
  onClose,
  onCreated,
}: {
  roles: RoleDto[]
  onClose: () => void
  onCreated: (name: string) => void | Promise<void>
}) {
  const defaultRoleId = roles.find((r) => r.code === 'agent')?.id ?? roles[0]?.id ?? ''
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [roleId, setRoleId] = useState(defaultRoleId)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    if (!name.trim()) {
      setError('Name is required.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (!roleId) {
      setError('Select a role.')
      return
    }
    setError('')
    setSaving(true)
    try {
      const created = await createUser({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        roleId,
      })
      await onCreated(created.name)
    } catch (err) {
      setError(errorMessage(err, 'Could not create the user.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal>
      <div className="overlay" onClick={onClose} role="presentation">
        <div
          className="sheet sheet-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-user-title"
          data-testid="create-user-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="sheet-grab" />
          <div className="sheet-head">
            <div>
              <h2 id="create-user-title">Add account</h2>
              <p>They sign in with this email and password.</p>
            </div>
            <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>
          <form className="form-grid" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="cu-name">Full name</label>
              <input
                id="cu-name"
                data-testid="user-form-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sana Kapoor"
                autoFocus
              />
            </div>
            <div className="field">
              <label htmlFor="cu-email">Email (username)</label>
              <input
                id="cu-email"
                data-testid="user-form-email"
                type="email"
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@resort.com"
              />
            </div>
            <div className="field">
              <label htmlFor="cu-password">Temporary password</label>
              <input
                id="cu-password"
                data-testid="user-form-password"
                type="text"
                autoComplete="off"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
            </div>
            <div className="field">
              <label htmlFor="cu-role">Role</label>
              <select
                id="cu-role"
                data-testid="user-form-role"
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
              >
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </div>
            {error ? (
              <p className="error-text" role="alert" data-testid="user-form-error">
                {error}
              </p>
            ) : null}
            <div className="form-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                data-testid="user-form-submit"
                disabled={saving}
              >
                {saving ? 'Adding…' : 'Add account'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Modal>
  )
}

function ResetPasswordModal({
  user,
  onClose,
  onDone,
}: {
  user: UserDto
  onClose: () => void
  onDone: (message: string) => void | Promise<void>
}) {
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setError('')
    setSaving(true)
    try {
      await resetUserPassword(user.id, newPassword)
      await onDone(`Password reset for ${user.name}. They must sign in again.`)
    } catch (err) {
      setError(errorMessage(err, 'Could not reset the password.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal>
      <div className="overlay" onClick={onClose} role="presentation">
        <div
          className="sheet sheet-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-password-title"
          data-testid="reset-password-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="sheet-grab" />
          <div className="sheet-head">
            <div>
              <h2 id="reset-password-title">Reset password</h2>
              <p>
                Set a new password for <strong>{user.name}</strong> ({user.email}). Their existing
                sessions will be signed out.
              </p>
            </div>
            <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>
          <form className="form-grid" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="rp-new">New password</label>
              <input
                id="rp-new"
                data-testid="reset-password-input"
                type="text"
                autoComplete="off"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                autoFocus
              />
            </div>
            <div className="field">
              <label htmlFor="rp-confirm">Confirm new password</label>
              <input
                id="rp-confirm"
                data-testid="reset-password-confirm"
                type="text"
                autoComplete="off"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
            {error ? (
              <p className="error-text" role="alert" data-testid="reset-password-error">
                {error}
              </p>
            ) : null}
            <div className="form-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                data-testid="reset-password-submit"
                disabled={saving}
              >
                {saving ? 'Resetting…' : 'Reset password'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Modal>
  )
}
