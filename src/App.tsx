import { useAuth } from './auth/AuthContext'
import { LoginPage } from './auth/LoginPage'
import { BrandMark } from './components/BrandMark'
import { Workspace } from './Workspace'

export default function App() {
  const { status, user } = useAuth()

  if (status === 'loading') {
    return (
      <div className="app-splash" data-testid="auth-loading">
        <div className="app-splash-card">
          <BrandMark />
          <strong>ResortDesk</strong>
          <span>Checking your session…</span>
        </div>
      </div>
    )
  }

  if (status === 'guest' || !user) {
    return <LoginPage />
  }

  return <Workspace user={user} />
}
