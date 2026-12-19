import { generateSalt, getInitials, hashPassword, normalizeEmail } from './crypto'
import type { AuthSession, SafeUser, UserAccount, UserRole } from './types'

export const USERS_STORAGE_KEY = 'resortdesk.users.v1'
export const SESSION_STORAGE_KEY = 'resortdesk.session.v1'

export interface DemoAccountSeed {
  id: string
  name: string
  email: string
  title: string
  role: UserRole
  password: string
}

export const DEMO_ACCOUNT_SEEDS: readonly DemoAccountSeed[] = [
  {
    id: 'staff-sk',
    name: 'Sana Kapoor',
    email: 'sana@resortdesk.in',
    title: 'Sales lead',
    role: 'admin',
    password: 'Password123!',
  },
  {
    id: 'staff-ar',
    name: 'Arjun Rao',
    email: 'arjun@resortdesk.in',
    title: 'Sales executive',
    role: 'manager',
    password: 'Password123!',
  },
  {
    id: 'staff-mp',
    name: 'Meera Patel',
    email: 'meera@resortdesk.in',
    title: 'Front desk',
    role: 'agent',
    password: 'Password123!',
  },
]

export function toSafeUser(account: UserAccount): SafeUser {
  const { passwordHash: _hash, passwordSalt: _salt, ...safe } = account
  void _hash
  void _salt
  return safe
}

export async function createSeedUsers(): Promise<UserAccount[]> {
  const now = new Date().toISOString()
  return Promise.all(
    DEMO_ACCOUNT_SEEDS.map(async (seed) => {
      const passwordSalt = generateSalt()
      const passwordHash = await hashPassword(seed.password, passwordSalt)
      return {
        id: seed.id,
        name: seed.name,
        email: normalizeEmail(seed.email),
        initials: getInitials(seed.name),
        title: seed.title,
        role: seed.role,
        active: true,
        passwordSalt,
        passwordHash,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: null,
      }
    }),
  )
}

export function loadUsersFromStorage(): UserAccount[] | null {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed) || parsed.length === 0) return null
    const valid = parsed.filter(
      (item): item is UserAccount =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as UserAccount).id === 'string' &&
            typeof (item as UserAccount).email === 'string' &&
            typeof (item as UserAccount).passwordHash === 'string' &&
            typeof (item as UserAccount).passwordSalt === 'string',
        ),
    )
    return valid.length > 0 ? valid : null
  } catch {
    return null
  }
}

export function saveUsersToStorage(users: UserAccount[]): void {
  localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users))
}

export function loadSessionFromStorage(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<AuthSession>
    if (
      !parsed ||
      typeof parsed.token !== 'string' ||
      typeof parsed.userId !== 'string' ||
      typeof parsed.expiresAt !== 'string'
    ) {
      return null
    }
    if (Date.parse(parsed.expiresAt) <= Date.now()) {
      localStorage.removeItem(SESSION_STORAGE_KEY)
      return null
    }
    return parsed as AuthSession
  } catch {
    return null
  }
}

export function saveSessionToStorage(session: AuthSession | null): void {
  if (!session) {
    localStorage.removeItem(SESSION_STORAGE_KEY)
    return
  }
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
}
