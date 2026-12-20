import { apiRequest } from './http'

export interface RoleRef {
  id: string
  code: string
  name: string
}

export interface UserDto {
  id: string
  email: string
  name: string
  role: RoleRef | null
  active: boolean
  lastLoginAt: string | null
  createdAt: string
  updatedAt: string
}

export interface AccessDto {
  id: string
  code: string
  name: string
  module: string
  description: string | null
}

export interface RoleDto {
  id: string
  code: string
  name: string
  description: string | null
  isSystem: boolean
  access: AccessDto[]
  userCount: number
  createdAt: string
  updatedAt: string
}

export interface CreateUserInput {
  email: string
  name: string
  password: string
  roleId: string
}

export interface UpdateUserInput {
  name?: string
  roleId?: string
  active?: boolean
}

export interface CreateRoleInput {
  name: string
  code: string
  description?: string | null
  accessIds: string[]
}

export interface UpdateRoleInput {
  name?: string
  description?: string | null
  accessIds?: string[]
}

// ── Users ────────────────────────────────────────────────────────────────────

export function listUsers(includeInactive = false): Promise<UserDto[]> {
  return apiRequest<UserDto[]>(`/users?includeInactive=${includeInactive ? 'true' : 'false'}`)
}

export function createUser(input: CreateUserInput): Promise<UserDto> {
  return apiRequest<UserDto>('/users', { method: 'POST', body: input })
}

export function updateUser(id: string, patch: UpdateUserInput): Promise<UserDto> {
  return apiRequest<UserDto>(`/users/${id}`, { method: 'PATCH', body: patch })
}

export function resetUserPassword(id: string, newPassword: string): Promise<UserDto> {
  return apiRequest<UserDto>(`/users/${id}/reset-password`, {
    method: 'POST',
    body: { newPassword },
  })
}

// ── Roles & access ───────────────────────────────────────────────────────────

export function listRoles(): Promise<RoleDto[]> {
  return apiRequest<RoleDto[]>('/roles')
}

export function createRole(input: CreateRoleInput): Promise<RoleDto> {
  return apiRequest<RoleDto>('/roles', { method: 'POST', body: input })
}

export function updateRole(id: string, patch: UpdateRoleInput): Promise<RoleDto> {
  return apiRequest<RoleDto>(`/roles/${id}`, { method: 'PATCH', body: patch })
}

export function deleteRole(id: string): Promise<null> {
  return apiRequest<null>(`/roles/${id}`, { method: 'DELETE' })
}

export function listAccess(): Promise<AccessDto[]> {
  return apiRequest<AccessDto[]>('/access')
}
