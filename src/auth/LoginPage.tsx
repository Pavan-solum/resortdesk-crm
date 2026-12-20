import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { BrandMark } from '../components/BrandMark'
import { useAuth } from './AuthContext'

type AuthMode = 'signin' | 'signup' | 'forgot'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validatePassword(pw: string): string | null {
  if (pw.length < 8) return 'Password must be at least 8 characters.'
  if (!/[A-Za-z]/.test(pw)) return 'Password must include at least one letter.'
  if (!/\d/.test(pw)) return 'Password must include at least one number.'
  return null
}

export function LoginPage() {
  const { login, signup, requestPasswordReset } = useAuth()
  const [mode, setMode] = useState<AuthMode>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function switchMode(next: AuthMode) {
    setMode(next)
    setError('')
    setNotice('')
    setPassword('')
    setConfirmPassword('')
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

    if (mode === 'signup') {
      if (name.trim().length < 2) {
        setError('Please enter your full name.')
        return
      }
      const pwErr = validatePassword(password)
      if (pwErr) {
        setError(pwErr)
        return
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.')
        return
      }
      setError('')
      setNotice('')
      setSubmitting(true)
      try {
        const result = await signup(name, trimmedEmail, password)
        if (result.needsEmailConfirmation) {
          setNotice(
            'Account created! Please check your email and click the confirmation link before signing in.',
          )
          setMode('signin')
          setPassword('')
          setConfirmPassword('')
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not create your account.')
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

        {mode !== 'forgot' ? (
          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={`auth-tab${mode === 'signin' ? ' active' : ''}`}
              onClick={() => switchMode('signin')}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={`auth-tab${mode === 'signup' ? ' active' : ''}`}
              onClick={() => switchMode('signup')}
            >
              Create account
            </button>
          </div>
        ) : null}

        <div className="login-head">
          <h1>
            {mode === 'signin'
              ? 'Welcome back'
              : mode === 'signup'
                ? 'Create your account'
                : 'Reset password'}
          </h1>
          <p>
            {mode === 'signin'
              ? 'Sign in with your work email and password to open your desk.'
              : mode === 'signup'
                ? 'New accounts start as Agent. An Admin can update your role later.'
                : 'Enter your work email and we will send you a password reset link.'}
          </p>
        </div>

        <form className="form-grid login-form" onSubmit={handleSubmit} noValidate>
          {mode === 'signup' ? (
            <div className="field">
              <label htmlFor="login-name">Full name</label>
              <input
                id="login-name"
                type="text"
                autoComplete="name"
                placeholder="Priya Nair"
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  if (error) setError('')
                }}
              />
            </div>
          ) : null}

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

          {mode !== 'forgot' ? (
            <div className="field">
              <label htmlFor="login-password">Password</label>
              <div className="password-wrap">
                <input
                  id="login-password"
                  data-testid="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'signin' ? 'Your password' : 'Min 8 chars, letter & number'}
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

          {mode === 'signup' ? (
            <div className="field">
              <label htmlFor="login-confirm">Confirm password</label>
              <input
                id="login-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Re-enter password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value)
                  if (error) setError('')
                }}
              />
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
                {mode === 'signin'
                  ? 'Signing in…'
                  : mode === 'signup'
                    ? 'Creating account…'
                    : 'Sending link…'}
              </>
            ) : mode === 'signin' ? (
              'Sign in'
            ) : mode === 'signup' ? (
              'Create account'
            ) : (
              'Send reset link'
            )}
          </button>
        </form>

        <div className="login-foot">
          {mode === 'signin' ? (
            <button
              type="button"
              className="link-btn"
              onClick={() => switchMode('forgot')}
            >
              Forgot your password?
            </button>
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
