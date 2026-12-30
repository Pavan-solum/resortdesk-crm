import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { BrandMark } from '../components/BrandMark'
import { useAuth } from './AuthContext'

type AuthMode = 'signin' | 'forgot'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function LoginPage() {
  const { login, requestPasswordReset } = useAuth()
  const [mode, setMode] = useState<AuthMode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function switchMode(next: AuthMode) {
    setMode(next)
    setError('')
    setNotice('')
    setPassword('')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (submitting) return

    const trimmedEmail = email.trim().toLowerCase()
    if (!trimmedEmail) {
      setError('Please enter your email address.')
      return
    }
    if (!EMAIL_RE.test(trimmedEmail)) {
      setError('Please enter a valid email address.')
      return
    }

    if (mode === 'forgot') {
      setError('')
      setNotice('')
      setSubmitting(true)
      try {
        await requestPasswordReset(trimmedEmail)
        setNotice('If an account exists for that email, a password reset link has been sent.')
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not send reset email.')
      } finally {
        setSubmitting(false)
      }
      return
    }

    if (!password) {
      setError('Please enter your password.')
      return
    }

    setError('')
    setNotice('')
    setSubmitting(true)
    try {
      await login(trimmedEmail, password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-shell">
      <div className="login-card">
        <div className="login-brand">
          <BrandMark />
          <div className="brand-text">
            <span className="brand-name">ResortDesk</span>
            <span className="brand-tag">Sales CRM</span>
          </div>
        </div>

        <div className="login-head">
          <h1>{mode === 'signin' ? 'Welcome back' : 'Reset password'}</h1>
          <p>
            {mode === 'signin'
              ? 'Sign in with your work email and password to open your desk.'
              : 'Enter your work email and we will send you a password reset link.'}
          </p>
        </div>

        <form className="form-grid login-form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              data-testid="login-email"
              type="email"
              autoComplete="username"
              inputMode="email"
              placeholder="you@resort.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (error) setError('')
              }}
              autoFocus
            />
          </div>

          {mode === 'signin' ? (
            <div className="field">
              <label htmlFor="login-password">Password</label>
              <div className="password-wrap">
                <input
                  id="login-password"
                  data-testid="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Your password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (error) setError('')
                  }}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          ) : null}

          {error ? (
            <p className="login-error" role="alert" data-testid="login-error">
              {error}
            </p>
          ) : null}

          {notice ? (
            <p className="login-notice" role="status">
              {notice}
            </p>
          ) : null}

          <button
            type="submit"
            className="btn btn-primary login-submit"
            data-testid="login-submit"
            disabled={submitting}
          >
            {submitting ? (
              <>
                <LoaderCircle size={16} className="spin" />{' '}
                {mode === 'signin' ? 'Signing in…' : 'Sending link…'}
              </>
            ) : mode === 'signin' ? (
              'Sign in'
            ) : (
              'Send reset link'
            )}
          </button>
        </form>

        <div className="login-foot">
          {mode === 'signin' ? (
            <>
              <button
                type="button"
                className="link-btn"
                onClick={() => switchMode('forgot')}
              >
                Forgot your password?
              </button>
              <p style={{ margin: '0.55rem 0 0' }}>
                Accounts are created by an administrator.
              </p>
            </>
          ) : (
            <button
              type="button"
              className="link-btn"
              onClick={() => switchMode('signin')}
            >
              Back to sign in
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
