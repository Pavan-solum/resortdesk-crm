import { useState, type FormEvent } from 'react'
import { Check, Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck, UserPlus } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { ROLE_LABELS } from '../auth/permissions'
import { DEMO_ACCOUNT_SEEDS } from '../auth/storage'

type AuthMode = 'signin' | 'signup'

interface AuthScreenProps {
  onSuccess: (message: string) => void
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

export function AuthScreen({ onSuccess }: AuthScreenProps) {
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<AuthMode>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const hasLength = password.length >= 8
  const hasLetter = /[A-Za-z]/.test(password)
  const hasNumber = /\d/.test(password)

  function switchMode(next: AuthMode) {
    setMode(next)
    setError('')
    setPassword('')
    setConfirmPassword('')
  }

  function fillDemo(demoEmail: string, demoPassword: string) {
    setMode('signin')
    setEmail(demoEmail)
    setPassword(demoPassword)
    setError('')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')

    if (mode === 'signup' && password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'signin') {
        const signedIn = await signIn(email, password, remember)
        onSuccess(`Welcome back, ${signedIn.name.split(' ')[0]}`)
      } else {
        const created = await signUp({ name, email, password })
        onSuccess(`Account created — welcome, ${created.name.split(' ')[0]}`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-layout">
        <section className="auth-hero" aria-label="ResortDesk overview">
          <div className="brand">
            <BrandMark />
            <div className="brand-text">
              <span className="brand-name">ResortDesk</span>
              <span className="brand-tag">Sales CRM</span>
            </div>
          </div>

          <div className="auth-hero-copy">
            <span className="chip auth-hero-chip">
              <ShieldCheck size={14} /> Role-based access control
            </span>
            <h1>Secure follow-ups for every resort enquiry.</h1>
            <p>
              Sign in to manage Excel imports, phone calls, and WhatsApp follow-ups with
              scoped visibility for admins, managers, and sales agents.
            </p>
          </div>

          <ul className="auth-feature-list">
            <li>
              <KeyRound size={16} />
              <span>PBKDF2-SHA256 salted password hashing and expiring sessions</span>
            </li>
            <li>
              <Lock size={16} />
              <span>Role-scoped permissions across leads, imports, insights, and users</span>
            </li>
            <li>
              <UserPlus size={16} />
              <span>Self-service signup defaults to least-privilege Agent access</span>
            </li>
          </ul>
        </section>

        <section className="auth-card panel">
          <div className="auth-mobile-brand">
            <BrandMark />
            <div className="brand-text">
              <span className="brand-name">ResortDesk</span>
              <span className="brand-tag">Sales CRM</span>
            </div>
          </div>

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

          <div className="auth-card-head">
            <h2>{mode === 'signin' ? 'Sign in to your workspace' : 'Create your account'}</h2>
            <p>
              {mode === 'signin'
                ? 'Use your work email and password to continue.'
                : 'New accounts start as Agent. An admin can update your role later.'}
            </p>
          </div>

          <form className="form-grid" onSubmit={handleSubmit} noValidate>
            {mode === 'signup' ? (
              <div className="field">
                <label htmlFor="auth-name">Full name</label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  placeholder="Priya Nair"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value)
                    if (error) setError('')
                  }}
                  required
                />
              </div>
            ) : null}

            <div className="field">
              <label htmlFor="auth-email">Work email</label>
              <div className="input-icon-wrap">
                <Mail size={16} className="input-icon" aria-hidden />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@resortdesk.in"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (error) setError('')
                  }}
                  required
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="auth-password">Password</label>
              <div className="input-icon-wrap">
                <Lock size={16} className="input-icon" aria-hidden />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'signin' ? 'Enter password' : 'At least 8 characters'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (error) setError('')
                  }}
                  required
                />
                <button
                  type="button"
                  className="input-action-btn"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {mode === 'signup' ? (
              <>
                <ul className="password-rules" aria-label="Password requirements">
                  <li className={hasLength ? 'met' : ''}>
                    <Check size={13} aria-hidden /> 8+ characters
                  </li>
                  <li className={hasLetter ? 'met' : ''}>
                    <Check size={13} aria-hidden /> At least one letter
                  </li>
                  <li className={hasNumber ? 'met' : ''}>
                    <Check size={13} aria-hidden /> At least one number
                  </li>
                </ul>

                <div className="field">
                  <label htmlFor="auth-confirm">Confirm password</label>
                  <input
                    id="auth-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Re-enter password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value)
                      if (error) setError('')
                    }}
                    required
                  />
                </div>
              </>
            ) : (
              <label className="mine-toggle auth-remember">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                <span>Keep me signed in for 7 days</span>
              </label>
            )}

            {error ? (
              <p className="error-text" role="alert">
                {error}
              </p>
            ) : null}

            <button type="submit" className="btn btn-primary auth-submit" disabled={submitting}>
              {submitting
                ? mode === 'signin'
                  ? 'Signing in…'
                  : 'Creating account…'
                : mode === 'signin'
                  ? 'Sign in'
                  : 'Create account'}
            </button>
          </form>

          {mode === 'signin' ? (
            <div className="demo-accounts">
              <div className="demo-accounts-head">
                <strong>Demo accounts</strong>
                <span>Password: <code>Password123!</code></span>
              </div>
              <div className="demo-account-list">
                {DEMO_ACCOUNT_SEEDS.map((acct) => (
                  <button
                    key={acct.id}
                    type="button"
                    className="demo-account-btn"
                    onClick={() => fillDemo(acct.email, acct.password)}
                  >
                    <div className="demo-account-meta">
                      <strong>{acct.name}</strong>
                      <span>{acct.email}</span>
                    </div>
                    <span className={`chip role-chip role-${acct.role}`}>
                      {ROLE_LABELS[acct.role]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <p className="auth-footnote">
            Demo mode: accounts and hashed credentials are stored locally in this browser.
          </p>
        </section>
      </div>
    </div>
  )
}
