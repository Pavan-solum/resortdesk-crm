export type UserRole = 'admin' | 'manager' | 'agent'

export type Permission =
  | 'leads:view_all'
  | 'leads:create'
  | 'leads:edit_any'
  | 'leads:edit_own'
  | 'leads:assign'
  | 'leads:delete'
  | 'leads:import'
  | 'insights:view'
  | 'users:view'
  | 'users:create'
  | 'users:manage'
  | 'system:reset_demo'

export interface UserAccount {
  id: string
  name: string
  email: string
  initials: string
  title: string
  role: UserRole
  active: boolean
  passwordSalt: string
  passwordHash: string
  createdAt: string
  updatedAt: string
  lastLoginAt: string | null
}

export type SafeUser = Omit<UserAccount, 'passwordSalt' | 'passwordHash'>

export interface AuthSession {
  token: string
  userId: string
  createdAt: string
  expiresAt: string
}

export interface SignUpInput {
  name: string
  email: string
  password: string
}

export interface CreateUserInput {
  name: string
  email: string
  password: string
  role: UserRole
  title?: string
}
