import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  fetchMe,
  loginRequest,
  logoutAllRequest,
  logoutRequest,
  restoreSession,
  type AuthUser,
} from '../lib/authApi'
import { setAccessToken, setSessionExpiredHandler } from '../lib/http'

export type AuthStatus = 'loading' | 'authenticated' | 'guest'

interface AuthContextValue {
  status: AuthStatus
  user: AuthUser | null
  can: (code: string) => boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  logoutAll: () => Promise<void>
  refreshUser: () => Promise<AuthUser | null>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<AuthUser | null>(null)

  useEffect(() => {
    let cancelled = false
    setSessionExpiredHandler(() => {
      if (cancelled) return
      setAccessToken(null)
      setUser(null)
      setStatus('guest')
    })

    restoreSession()
      .then((restored) => {
        if (cancelled) return
        if (restored) {
          setUser(restored)
          setStatus('authenticated')
        } else {
          setUser(null)
          setStatus('guest')
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUser(null)
          setStatus('guest')
        }
      })

    return () => {
      cancelled = true
      setSessionExpiredHandler(null)
    }
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    await loginRequest(email, password)
    const me = await fetchMe()
    setUser(me)
    setStatus('authenticated')
  }, [])

  const logout = useCallback(async () => {
    await logoutRequest()
    setUser(null)
    setStatus('guest')
  }, [])

  const logoutAll = useCallback(async () => {
    await logoutAllRequest()
    setUser(null)
    setStatus('guest')
  }, [])

  const refreshUser = useCallback(async () => {
    try {
      const me = await fetchMe()
      setUser(me)
      return me
    } catch {
      return null
    }
  }, [])

  const can = useCallback(
    (code: string) => Boolean(user?.access.includes(code)),
    [user],
  )

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, can, login, logout, logoutAll, refreshUser }),
    [status, user, can, login, logout, logoutAll, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
