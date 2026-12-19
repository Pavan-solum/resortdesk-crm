import { Modal } from './Modal'
import { useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { changePasswordRequest } from '../lib/authApi'

interface ChangePasswordModalProps {
  onClose: () => void
  onDone: (message: string) => void
}

export function ChangePasswordModal({ onClose, onDone }: ChangePasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    if (!currentPassword) {
      setError('Enter your current password.')
      return
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.')
      return
    }
    if (newPassword === currentPassword) {
      setError('New password must be different from the current password.')
      return
    }
    setError('')
    setSaving(true)
    try {
      await changePasswordRequest(currentPassword, newPassword)
      onDone('Password changed. Other sessions were signed out.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change your password.')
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
          aria-labelledby="change-password-title"
          data-testid="change-password-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="sheet-grab" />
          <div className="sheet-head">
            <div>
              <h2 id="change-password-title">Change password</h2>
              <p>Other devices will be signed out after the change.</p>
            </div>
            <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>

          <form className="form-grid" onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="cp-current">Current password</label>
              <input
                id="cp-current"
                data-testid="cp-current"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoFocus
              />
            </div>
            <div className="field">
              <label htmlFor="cp-new">New password</label>
              <input
                id="cp-new"
                data-testid="cp-new"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
            </div>
            <div className="field">
              <label htmlFor="cp-confirm">Confirm new password</label>
              <input
                id="cp-confirm"
                data-testid="cp-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
            {error ? (
              <p className="error-text" role="alert" data-testid="cp-error">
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
                data-testid="cp-submit"
                disabled={saving}
              >
                {saving ? 'Saving…' : 'Update password'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Modal>
  )
}
