import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  generateSalt,
  generateToken,
  getInitials,
  hashPassword,
  normalizeEmail,
  validateEmail,
  validatePassword,
  verifyPassword,
} from './crypto'
import { hasPermission } from './permissions'
import {
  createSeedUsers,
  loadSessionFromStorage,
  loadUsersFromStorage,
  saveSessionToStorage,
  saveUsersToStorage,
  toSafeUser,
} from './storage'
import type {
  AuthSession,
  CreateUserInput,
  Permission,
  SafeUser,
  SignUpInput,
  UserAccount,
  UserRole,
} from './types'

const SESSION_DURATION_MS = 24 * 60 * 60 * 1000 // 24 hours
const REMEMBER_DURATION_MS = 7 * 24 * 60 * 60 * 1000 // 7 days

interface AuthContextValue {
  ready: boolean
  user: SafeUser | null
  session: AuthSession | null
  users: SafeUser[]
  activeUsers: SafeUser[]
  can: (permission: Permission) => boolean
  signIn: (email: string, password: string, remember?: boolean) => Promise<SafeUser>
  signUp: (input: SignUpInput) => Promise<SafeUser>
  signOut: () => void
  createUser: (input: CreateUserInput) => Promise<SafeUser>
  updateUserRole: (userId: string, role: UserRole) => void
  setUserActive: (userId: string, active: boolean) => void
  resetUserPassword: (userId: string, newPassword: string) => Promise<void>
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<void>
  deleteUser: (userId: string) => void
  getUserById: (userId: string) => SafeUser | undefined
}

const AuthContext = createContext<AuthContextValue | null>(null)

function countActiveAdmins(accounts: UserAccount[], excludeId?: string): number {
  return accounts.filter((u) => u.id !== excludeId && u.role === 'admin' && u.active).length
}

function buildSession(userId: string, remember: boolean): AuthSession {
  const now = Date.now()
  const ttl = remember ? REMEMBER_DURATION_MS : SESSION_DURATION_MS
  return {
    token: generateToken(),
    userId,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttl).toISOString(),
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [accounts, setAccounts] = useState<UserAccount[]>([])
  const [session, setSession] = useState<AuthSession | null>(null)
  const accountsRef = useRef<UserAccount[]>([])

  useEffect(() => {
    accountsRef.current = accounts
  }, [accounts])

  const commitAccounts = useCallback((next: UserAccount[]) => {
    accountsRef.current = next
    setAccounts(next)
    saveUsersToStorage(next)
  }, [])

  const commitSession = useCallback((next: AuthSession | null) => {
    setSession(next)
    saveSessionToStorage(next)
  }, [])

  useEffect(() => {
    let cancelled = false

    async function bootstrap() {
      let stored = loadUsersFromStorage()
      if (!stored) {
        stored = await createSeedUsers()
        if (!cancelled) {
          saveUsersToStorage(stored)
        }
      }
      if (cancelled) return

      accountsRef.current = stored
      setAccounts(stored)

      const savedSession = loadSessionFromStorage()
      if (savedSession) {
        const account = stored.find((u) => u.id === savedSession.userId && u.active)
        if (account) {
          setSession(savedSession)
        } else {
          saveSessionToStorage(null)
        }
      }

      setReady(true)
    }

    void bootstrap()
    return () => {
      cancelled = true
    }
  }, [])

  const user = useMemo<SafeUser | null>(() => {
    if (!session) return null
    const found = accounts.find((u) => u.id === session.userId && u.active)
    return found ? toSafeUser(found) : null
  }, [accounts, session])

  // Auto-clear expired session while app is open
  useEffect(() => {
    if (!session) return
    const remaining = Date.parse(session.expiresAt) - Date.now()
    const delay = Math.max(0, Math.min(remaining, 2_147_000_000))
    const id = window.setTimeout(() => commitSession(null), delay)
    return () => window.clearTimeout(id)
  }, [session, commitSession])

  const users = useMemo(() => accounts.map(toSafeUser), [accounts])
  const activeUsers = useMemo(() => users.filter((u) => u.active), [users])

  const can = useCallback(
    (permission: Permission) => hasPermission(user, permission),
    [user],
  )

  const assertPermission = useCallback(
    (permission: Permission) => {
      if (!hasPermission(user, permission)) {
        throw new Error('You do not have permission to perform this action.')
      }
    },
    [user],
  )

  const signIn = useCallback(
    async (email: string, password: string, remember = false): Promise<SafeUser> => {
      const normalized = normalizeEmail(email)
      if (!normalized || !password) {
        throw new Error('Please enter both email and password.')
      }

      const account = accountsRef.current.find((u) => u.email === normalized)
      if (!account) {
        throw new Error('Invalid email or password.')
      }

      const valid = await verifyPassword(password, account.passwordSalt, account.passwordHash)
      if (!valid) {
        throw new Error('Invalid email or password.')
      }

      if (!account.active) {
        throw new Error('This account has been deactivated. Contact an administrator.')
      }

      const now = new Date().toISOString()
      const updated = accountsRef.current.map((u) =>
        u.id === account.id ? { ...u, lastLoginAt: now, updatedAt: now } : u,
      )
      commitAccounts(updated)

      const nextSession = buildSession(account.id, remember)
      commitSession(nextSession)

      const refreshed = updated.find((u) => u.id === account.id)!
      return toSafeUser(refreshed)
    },
    [commitAccounts, commitSession],
  )

  const signUp = useCallback(
    async (input: SignUpInput): Promise<SafeUser> => {
      const name = input.name.trim()
      const email = normalizeEmail(input.email)
      if (name.length < 2) {
        throw new Error('Please enter your full name.')
      }
      if (!validateEmail(email)) {
        throw new Error('Please enter a valid email address.')
      }
      const passwordError = validatePassword(input.password)
      if (passwordError) {
        throw new Error(passwordError)
      }
      if (accountsRef.current.some((u) => u.email === email)) {
        throw new Error('An account with this email already exists.')
      }

      const now = new Date().toISOString()
      const passwordSalt = generateSalt()
      const passwordHash = await hashPassword(input.password, passwordSalt)

      // Self-registered accounts always receive the lowest-privilege role ('agent').
      const account: UserAccount = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        name,
        email,
        initials: getInitials(name),
        title: 'Sales agent',
        role: 'agent',
        active: true,
        passwordSalt,
        passwordHash,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
      }

      commitAccounts([...accountsRef.current, account])
      commitSession(buildSession(account.id, false))
      return toSafeUser(account)
    },
    [commitAccounts, commitSession],
  )

  const signOut = useCallback(() => {
    commitSession(null)
  }, [commitSession])

  const createUser = useCallback(
    async (input: CreateUserInput): Promise<SafeUser> => {
      assertPermission('users:create')
      const name = input.name.trim()
      const email = normalizeEmail(input.email)
      if (name.length < 2) {
        throw new Error('Full name must be at least 2 characters.')
      }
      if (!validateEmail(email)) {
        throw new Error('Please enter a valid email address.')
      }
      const passwordError = validatePassword(input.password)
      if (passwordError) {
        throw new Error(passwordError)
      }
      if (accountsRef.current.some((u) => u.email === email)) {
        throw new Error('A user with this email already exists.')
      }

      const now = new Date().toISOString()
      const passwordSalt = generateSalt()
      const passwordHash = await hashPassword(input.password, passwordSalt)
      const defaultTitle =
        input.role === 'admin'
          ? 'Administrator'
          : input.role === 'manager'
            ? 'Sales manager'
            : 'Sales executive'

      const account: UserAccount = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        name,
        email,
        initials: getInitials(name),
        title: input.title?.trim() || defaultTitle,
        role: input.role,
        active: true,
        passwordSalt,
        passwordHash,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: null,
      }

      commitAccounts([...accountsRef.current, account])
      return toSafeUser(account)
    },
    [assertPermission, commitAccounts],
  )

  const updateUserRole = useCallback(
    (userId: string, role: UserRole) => {
      assertPermission('users:manage')
      const target = accountsRef.current.find((u) => u.id === userId)
      if (!target) throw new Error('User not found.')
      if (target.role === role) return
      if (target.role === 'admin' && role !== 'admin' && countActiveAdmins(accountsRef.current, userId) === 0) {
        throw new Error('Cannot demote the last active admin.')
      }
      const now = new Date().toISOString()
      commitAccounts(
        accountsRef.current.map((u) =>
          u.id === userId ? { ...u, role, updatedAt: now } : u,
        ),
      )
    },
    [assertPermission, commitAccounts],
  )

  const setUserActive = useCallback(
    (userId: string, active: boolean) => {
      assertPermission('users:manage')
      const target = accountsRef.current.find((u) => u.id === userId)
      if (!target) throw new Error('User not found.')
      if (!active && user?.id === userId) {
        throw new Error('You cannot deactivate your own account.')
      }
      if (!active && target.role === 'admin' && countActiveAdmins(accountsRef.current, userId) === 0) {
        throw new Error('Cannot deactivate the last active admin.')
      }
      const now = new Date().toISOString()
      commitAccounts(
        accountsRef.current.map((u) =>
          u.id === userId ? { ...u, active, updatedAt: now } : u,
        ),
      )
    },
    [assertPermission, commitAccounts, user],
  )

  const resetUserPassword = useCallback(
    async (userId: string, newPassword: string) => {
      assertPermission('users:manage')
      const passwordError = validatePassword(newPassword)
      if (passwordError) throw new Error(passwordError)
      const target = accountsRef.current.find((u) => u.id === userId)
      if (!target) throw new Error('User not found.')
      const passwordSalt = generateSalt()
      const passwordHash = await hashPassword(newPassword, passwordSalt)
      const now = new Date().toISOString()
      commitAccounts(
        accountsRef.current.map((u) =>
          u.id === userId ? { ...u, passwordSalt, passwordHash, updatedAt: now } : u,
        ),
      )
    },
    [assertPermission, commitAccounts],
  )

  const changeOwnPassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!user) throw new Error('You must be signed in.')
      const account = accountsRef.current.find((u) => u.id === user.id)
      if (!account) throw new Error('Account not found.')
      const valid = await verifyPassword(currentPassword, account.passwordSalt, account.passwordHash)
      if (!valid) throw new Error('Current password is incorrect.')
      const passwordError = validatePassword(newPassword)
      if (passwordError) throw new Error(passwordError)
      const passwordSalt = generateSalt()
      const passwordHash = await hashPassword(newPassword, passwordSalt)
      const now = new Date().toISOString()
      commitAccounts(
        accountsRef.current.map((u) =>
          u.id === user.id ? { ...u, passwordSalt, passwordHash, updatedAt: now } : u,
        ),
      )
    },
    [commitAccounts, user],
  )

  const deleteUser = useCallback(
    (userId: string) => {
      assertPermission('users:manage')
      const target = accountsRef.current.find((u) => u.id === userId)
      if (!target) throw new Error('User not found.')
      if (user?.id === userId) {
        throw new Error('You cannot delete your own account.')
      }
      if (target.role === 'admin' && countActiveAdmins(accountsRef.current, userId) === 0) {
        throw new Error('Cannot delete the last active admin.')
      }
      commitAccounts(accountsRef.current.filter((u) => u.id !== userId))
    },
    [assertPermission, commitAccounts, user],
  )

  const getUserById = useCallback(
    (userId: string) => users.find((u) => u.id === userId),
    [users],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      ready,
      user,
      session,
      users,
      activeUsers,
      can,
      signIn,
      signUp,
      signOut,
      createUser,
      updateUserRole,
      setUserActive,
      resetUserPassword,
      changeOwnPassword,
      deleteUser,
      getUserById,
    }),
    [
      ready,
      user,
      session,
      users,
      activeUsers,
      can,
      signIn,
      signUp,
      signOut,
      createUser,
      updateUserRole,
      setUserActive,
      resetUserPassword,
      changeOwnPassword,
      deleteUser,
      getUserById,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
