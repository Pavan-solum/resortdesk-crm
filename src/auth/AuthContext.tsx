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
  requestPasswordReset as requestPasswordResetApi,
  restoreSession,
  signUpRequest,
  type AuthUser,
  type SignUpResult,
} from '../lib/authApi'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

export type AuthStatus = 'loading' | 'authenticated' | 'guest'

interface AuthContextValue {
  configured: boolean
  status: AuthStatus
  user: AuthUser | null
  can: (code: string) => boolean
  login: (email: string, password: string) => Promise<void>
  signup: (name: string, email: string, password: string) => Promise<SignUpResult>
  requestPasswordReset: (email: string) => Promise<void>
  logout: () => Promise<void>
  logoutAll: () => Promise<void>
  refreshUser: () => Promise<AuthUser | null>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(isSupabaseConfigured ? 'loading' : 'guest')
  const [user, setUser] = useState<AuthUser | null>(null)

  useEffect(() => {
    if (!supabase) return
    let cancelled = false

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

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return
      if (event === 'SIGNED_OUT' || !session) {
        setUser(null)
        setStatus('guest')
        return
      }
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        window.setTimeout(() => {
          if (cancelled) return
          fetchMe()
            .then((me) => {
              if (!cancelled) {
                setUser(me)
                setStatus('authenticated')
              }
            })
            .catch(() => {
              if (!cancelled) {
                setUser(null)
                setStatus('guest')
              }
            })
        }, 0)
      }
    })

    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    await loginRequest(email, password)
    const me = await fetchMe()
    setUser(me)
    setStatus('authenticated')
  }, [])

  const signup = useCallback(async (name: string, email: string, password: string) => {
    const result = await signUpRequest(name, email, password)
    if (!result.needsEmailConfirmation) {
      const me = await fetchMe()
      setUser(me)
      setStatus('authenticated')
    }
    return result
  }, [])

  const requestPasswordReset = useCallback(async (email: string) => {
    await requestPasswordResetApi(email)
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
    () => ({
      configured: isSupabaseConfigured,
      status,
      user,
      can,
      login,
      signup,
      requestPasswordReset,
      logout,
      logoutAll,
      refreshUser,
    }),
    [status, user, can, login, signup, requestPasswordReset, logout, logoutAll, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
