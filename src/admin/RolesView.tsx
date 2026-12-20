import { Modal } from '../components/Modal'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Pencil, Plus, ShieldCheck, Trash2, X } from 'lucide-react'
import {
  createRole,
  deleteRole,
  listAccess,
  listRoles,
  updateRole,
  type AccessDto,
  type RoleDto,
} from '../lib/adminApi'

interface RolesViewProps {
  notify: (message: string) => void
  onRolesChanged: () => void
}

type ModalState = { mode: 'create' } | { mode: 'edit'; role: RoleDto } | null

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

function slugifyCode(value: string): string {
  let code = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_')
  if (!code) return ''
  if (!/^[a-z]/.test(code)) code = `role_${code}`
  return code.slice(0, 60)
}

function groupByModule(access: AccessDto[]): Array<{ module: string; items: AccessDto[] }> {
  const map = new Map<string, AccessDto[]>()
  for (const item of access) {
    const list = map.get(item.module) ?? []
    list.push(item)
    map.set(item.module, list)
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([module, items]) => ({ module, items }))
}

export function RolesView({ notify, onRolesChanged }: RolesViewProps) {
  const [roles, setRoles] = useState<RoleDto[]>([])
  const [access, setAccess] = useState<AccessDto[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [modal, setModal] = useState<ModalState>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [roleRows, accessRows] = await Promise.all([listRoles(), listAccess()])
      setRoles(roleRows)
      setAccess(accessRows)
      setLoadError('')
    } catch (err) {
      setLoadError(errorMessage(err, 'Could not load roles.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function handleDelete(role: RoleDto) {
    setBusyId(role.id)
    try {
      await deleteRole(role.id)
      setConfirmDeleteId(null)
      notify(`Role "${role.name}" deleted`)
      await load()
      onRolesChanged()
    } catch (err) {
      notify(errorMessage(err, 'Could not delete the role.'))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="section admin-section" data-testid="roles-view">
      <div className="admin-head">
        <div>
          <h2>Roles &amp; access</h2>
          <p>Roles decide which screens and actions a user can access.</p>
        </div>
        <div className="admin-head-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            data-testid="add-role-btn"
            onClick={() => setModal({ mode: 'create' })}
          >
            <Plus size={16} /> Add role
          </button>
        </div>
      </div>

      {loading ? (
        <div className="empty-state">
          <h3>Loading roles…</h3>
        </div>
      ) : loadError ? (
        <div className="empty-state">
          <h3>Could not load roles</h3>
          <p>{loadError}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : (
        <div className="role-grid">
          {roles.map((role) => {
            const confirming = confirmDeleteId === role.id
            const busy = busyId === role.id
            return (
              <article
                key={role.id}
                className="panel role-card"
                data-testid={`role-card-${role.code}`}
              >
                <div className="role-card-head">
                  <div>
                    <h2>
                      {role.name}
                      <span className="role-code">{role.code}</span>
                    </h2>
                    <p>{role.description || 'No description.'}</p>
                  </div>
                  <span className={`role-badge ${role.isSystem ? 'is-system' : 'is-custom'}`}>
                    {role.isSystem ? (
                      <>
                        <ShieldCheck size={13} /> System
                      </>
                    ) : (
                      'Custom'
                    )}
                  </span>
                </div>

                <div className="access-chips">
                  {role.access.length === 0 ? (
                    <span className="cell-muted">No access assigned</span>
                  ) : (
                    role.access.map((item) => (
                      <span key={item.id} className="access-chip" title={item.description ?? item.name}>
                        {item.code}
                      </span>
                    ))
                  )}
                </div>

                <div className="role-card-foot">
                  <span className="cell-muted">
                    {role.userCount} {role.userCount === 1 ? 'user' : 'users'}
                  </span>
                  <div className="row-actions">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          data-testid={`role-delete-confirm-${role.code}`}
                          disabled={busy}
                          onClick={() => void handleDelete(role)}
                        >
                          {busy ? 'Deleting…' : 'Confirm delete'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          data-testid={`role-edit-${role.code}`}
                          onClick={() => setModal({ mode: 'edit', role })}
                        >
                          <Pencil size={14} /> Edit
                        </button>
                        {!role.isSystem ? (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            data-testid={`role-delete-${role.code}`}
                            onClick={() => setConfirmDeleteId(role.id)}
                          >
                            <Trash2 size={14} /> Delete
                          </button>
                        ) : null}
                      </>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {modal ? (
        <RoleFormModal
          mode={modal.mode}
          role={modal.mode === 'edit' ? modal.role : undefined}
          access={access}
          onClose={() => setModal(null)}
          onSaved={async (message) => {
            setModal(null)
            notify(message)
            await load()
            onRolesChanged()
          }}
        />
      ) : null}
    </section>
  )
}

function RoleFormModal({
  mode,
  role,
  access,
  onClose,
  onSaved,
}: {
  mode: 'create' | 'edit'
  role?: RoleDto
  access: AccessDto[]
  onClose: () => void
  onSaved: (message: string) => void | Promise<void>
}) {
  const isAdminRole = role?.code === 'admin'
  const [name, setName] = useState(role?.name ?? '')
  const [code, setCode] = useState(role?.code ?? '')
  const [codeTouched, setCodeTouched] = useState(mode === 'edit')
  const [description, setDescription] = useState(role?.description ?? '')
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set((role?.access ?? []).map((a) => a.id)),
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const groups = useMemo(() => groupByModule(access), [access])

  function toggle(accessId: string) {
    if (isAdminRole) return
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(accessId)) next.delete(accessId)
      else next.add(accessId)
      return next
    })
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const trimmedName = name.trim()
    const trimmedCode = code.trim().toLowerCase()
    if (!trimmedName) {
      setError('Role name is required.')
      return
    }
    if (mode === 'create' && !/^[a-z][a-z0-9_]*$/.test(trimmedCode)) {
      setError('Code must start with a letter and use only lowercase letters, numbers or underscores.')
      return
    }
    setError('')
    setSaving(true)
    try {
      if (mode === 'create') {
        const created = await createRole({
          name: trimmedName,
          code: trimmedCode,
          description: description.trim() || null,
          accessIds: [...selected],
        })
        await onSaved(`Role "${created.name}" created`)
      } else if (role) {
        const updated = await updateRole(role.id, {
          name: trimmedName,
          description: description.trim() || null,
          ...(isAdminRole ? {} : { accessIds: [...selected] }),
        })
        await onSaved(`Role "${updated.name}" updated`)
      }
    } catch (err) {
      setError(errorMessage(err, 'Could not save the role.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal>
      <div className="overlay" onClick={onClose} role="presentation">
        <div
          className="sheet sheet-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="role-form-title"
          data-testid="role-form-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="sheet-grab" />
          <div className="sheet-head">
            <div>
              <h2 id="role-form-title">{mode === 'create' ? 'Add role' : `Edit ${role?.name}`}</h2>
              <p>Tick the access this role should have.</p>
            </div>
            <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>

          <form className="form-grid" onSubmit={handleSubmit} noValidate>
            <div className="form-grid two-col">
              <div className="field">
                <label htmlFor="rf-name">Role name</label>
                <input
                  id="rf-name"
                  data-testid="role-form-name"
                  value={name}
                  onChange={(e) => {
                    const value = e.target.value
                    setName(value)
                    if (mode === 'create' && !codeTouched) setCode(slugifyCode(value))
                  }}
                  placeholder="e.g. Front desk"
                  autoFocus
                />
              </div>
              <div className="field">
                <label htmlFor="rf-code">Code</label>
                <input
                  id="rf-code"
                  data-testid="role-form-code"
                  value={code}
                  disabled={mode === 'edit'}
                  onChange={(e) => {
                    setCodeTouched(true)
                    setCode(slugifyCode(e.target.value))
                  }}
                  placeholder="front_desk"
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="rf-desc">Description</label>
              <input
                id="rf-desc"
                data-testid="role-form-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this role for?"
              />
            </div>

            {isAdminRole ? (
              <p className="role-note">
                <ShieldCheck size={14} /> Admin always has every access and cannot be restricted.
              </p>
            ) : null}

            <div className="access-groups">
              {groups.map(({ module, items }) => (
                <fieldset key={module} className="access-group">
                  <legend>{module}</legend>
                  {items.map((item) => (
                    <label key={item.id} className="access-option">
                      <input
                        type="checkbox"
                        data-testid={`access-checkbox-${item.code}`}
                        checked={isAdminRole ? true : selected.has(item.id)}
                        disabled={isAdminRole}
                        onChange={() => toggle(item.id)}
                      />
                      <span>
                        <strong>{item.name}</strong>
                        <em>{item.code}</em>
                      </span>
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>

            {error ? (
              <p className="error-text" role="alert" data-testid="role-form-error">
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
                data-testid="role-form-submit"
                disabled={saving}
              >
                {saving ? 'Saving…' : mode === 'create' ? 'Create role' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Modal>
  )
}
