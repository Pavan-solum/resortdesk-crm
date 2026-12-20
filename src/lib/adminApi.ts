import { supabase } from './supabase'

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

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Check your .env.local file.')
  }
  return supabase
}

interface RawUserRow {
  id: string
  email: string
  name: string
  active: boolean
  last_login_at: string | null
  created_at: string
  updated_at: string
  role: RoleRef | null
}

function mapUserRow(row: RawUserRow): UserDto {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    active: row.active,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

interface RawRoleRow {
  id: string
  code: string
  name: string
  description: string | null
  is_system: boolean
  created_at: string
  updated_at: string
  role_access?: Array<{ access: AccessDto | null }>
}

async function extractFunctionError(error: unknown, fallback: string): Promise<string> {
  if (error && typeof error === 'object' && 'context' in error) {
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') {
      try {
        const body = (await ctx.json()) as { error?: string }
        if (body?.error) return body.error
      } catch {
        /* ignore */
      }
    }
  }
  if (error instanceof Error) {
    if (error.message.includes('Failed to send a request')) {
      return 'Admin Edge Function is not deployed yet. Run: supabase functions deploy admin-user-management'
    }
    return error.message
  }
  return fallback
}

// ── Users ────────────────────────────────────────────────────────────────────

export async function listUsers(includeInactive = false): Promise<UserDto[]> {
  const client = requireClient()
  let query = client
    .from('profiles')
    .select('id, email, name, active, last_login_at, created_at, updated_at, role:roles(id, code, name)')
    .order('created_at', { ascending: true })
  if (!includeInactive) {
    query = query.eq('active', true)
  }
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return (data as unknown as RawUserRow[]).map(mapUserRow)
}

export async function createUser(input: CreateUserInput): Promise<UserDto> {
  const client = requireClient()
  const { data, error } = await client.functions.invoke('admin-user-management', {
    body: {
      action: 'create_user',
      email: input.email,
      name: input.name,
      password: input.password,
      roleId: input.roleId,
    },
  })
  if (error || !data?.user) {
    throw new Error(await extractFunctionError(error, 'Could not create user.'))
  }
  return mapUserRow(data.user as RawUserRow)
}

export async function updateUser(id: string, patch: UpdateUserInput): Promise<UserDto> {
  const client = requireClient()
  const body: Record<string, unknown> = {}
  if (patch.name !== undefined) body.name = patch.name.trim()
  if (patch.roleId !== undefined) body.role_id = patch.roleId
  if (patch.active !== undefined) body.active = patch.active

  const { data, error } = await client
    .from('profiles')
    .update(body)
    .eq('id', id)
    .select('id, email, name, active, last_login_at, created_at, updated_at, role:roles(id, code, name)')
    .single()
  if (error) throw new Error(error.message)
  return mapUserRow(data as unknown as RawUserRow)
}

export async function resetUserPassword(id: string, newPassword: string): Promise<UserDto> {
  const client = requireClient()
  const { error } = await client.functions.invoke('admin-user-management', {
    body: { action: 'reset_password', userId: id, newPassword },
  })
  if (error) {
    throw new Error(await extractFunctionError(error, 'Could not reset password.'))
  }
  const { data, error: fetchErr } = await client
    .from('profiles')
    .select('id, email, name, active, last_login_at, created_at, updated_at, role:roles(id, code, name)')
    .eq('id', id)
    .single()
  if (fetchErr) throw new Error(fetchErr.message)
  return mapUserRow(data as unknown as RawUserRow)
}

// ── Roles & access ───────────────────────────────────────────────────────────

export async function listRoles(): Promise<RoleDto[]> {
  const client = requireClient()
  const [{ data: roleRows, error: roleErr }, { data: profileRows }] = await Promise.all([
    client
      .from('roles')
      .select(
        'id, code, name, description, is_system, created_at, updated_at, role_access(access(id, code, name, module, description))',
      )
      .order('is_system', { ascending: false })
      .order('created_at', { ascending: true }),
    client.from('profiles').select('role_id'),
  ])

  if (roleErr) throw new Error(roleErr.message)

  const counts = new Map<string, number>()
  for (const row of (profileRows ?? []) as Array<{ role_id: string }>) {
    counts.set(row.role_id, (counts.get(row.role_id) ?? 0) + 1)
  }

  return (roleRows as unknown as RawRoleRow[]).map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    isSystem: row.is_system,
    access: (row.role_access ?? [])
      .map((ra) => ra.access)
      .filter((a): a is AccessDto => Boolean(a)),
    userCount: counts.get(row.id) ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))
}

async function fetchRoleById(id: string): Promise<RoleDto> {
  const all = await listRoles()
  const found = all.find((r) => r.id === id)
  if (!found) throw new Error('Role not found.')
  return found
}

export async function createRole(input: CreateRoleInput): Promise<RoleDto> {
  const client = requireClient()
  const { data: created, error } = await client
    .from('roles')
    .insert({
      name: input.name.trim(),
      code: input.code.trim().toLowerCase(),
      description: input.description?.trim() || null,
      is_system: false,
    })
    .select('id')
    .single()
  if (error || !created) throw new Error(error?.message ?? 'Could not create role.')

  if (input.accessIds.length > 0) {
    const { error: linkErr } = await client
      .from('role_access')
      .insert(input.accessIds.map((accessId) => ({ role_id: created.id, access_id: accessId })))
    if (linkErr) throw new Error(linkErr.message)
  }

  return fetchRoleById(created.id)
}

export async function updateRole(id: string, patch: UpdateRoleInput): Promise<RoleDto> {
  const client = requireClient()
  const body: Record<string, unknown> = {}
  if (patch.name !== undefined) body.name = patch.name.trim()
  if (patch.description !== undefined) body.description = patch.description?.trim() || null

  if (Object.keys(body).length > 0) {
    const { error } = await client.from('roles').update(body).eq('id', id)
    if (error) throw new Error(error.message)
  }

  if (patch.accessIds !== undefined) {
    const { error: delErr } = await client.from('role_access').delete().eq('role_id', id)
    if (delErr) throw new Error(delErr.message)
    if (patch.accessIds.length > 0) {
      const { error: insErr } = await client
        .from('role_access')
        .insert(patch.accessIds.map((accessId) => ({ role_id: id, access_id: accessId })))
      if (insErr) throw new Error(insErr.message)
    }
  }

  return fetchRoleById(id)
}

export async function deleteRole(id: string): Promise<null> {
  const client = requireClient()
  const { error } = await client.from('roles').delete().eq('id', id)
  if (error) throw new Error(error.message)
  return null
}

export async function listAccess(): Promise<AccessDto[]> {
  const client = requireClient()
  const { data, error } = await client
    .from('access')
    .select('id, code, name, module, description')
    .order('module', { ascending: true })
    .order('code', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []) as AccessDto[]
}
