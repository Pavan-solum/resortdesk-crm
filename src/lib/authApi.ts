import { supabase } from './supabase'

export interface AuthUser {
  id: string
  email: string
  name: string
  role: { id: string; code: string; name: string }
  access: string[]
}

export interface SignUpResult {
  needsEmailConfirmation: boolean
}

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Copy .env.example to .env.local and add your keys.')
  }
  return supabase
}

interface ProfileJoinRow {
  id: string
  email: string
  name: string
  active: boolean
  role:
    | {
        id: string
        code: string
        name: string
        role_access?: Array<{ access: { code: string } | null }>
      }
    | null
}

async function fetchProfileWithAccess(userId: string): Promise<AuthUser> {
  const client = requireClient()
  const { data, error } = await client
    .from('profiles')
    .select(
      'id, email, name, active, role:roles(id, code, name, role_access(access(code)))',
    )
    .eq('id', userId)
    .single()

  if (error || !data) {
    throw new Error('Could not load your profile. Make sure the Supabase SQL migration has been run.')
  }

  const row = data as unknown as ProfileJoinRow
  if (!row.active) {
    await client.auth.signOut()
    throw new Error('This account has been deactivated. Contact an administrator.')
  }
  if (!row.role) {
    throw new Error('Your account has no assigned role. Contact an administrator.')
  }

  const access = (row.role.role_access ?? [])
    .map((ra) => ra.access?.code)
    .filter((code): code is string => Boolean(code))

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: { id: row.role.id, code: row.role.code, name: row.role.name },
    access,
  }
}

export async function loginRequest(email: string, password: string): Promise<void> {
  const client = requireClient()
  const normalized = email.trim().toLowerCase()
  const { data, error } = await client.auth.signInWithPassword({
    email: normalized,
    password,
  })
  if (error || !data.user) {
    if (error?.message?.toLowerCase().includes('email not confirmed')) {
      throw new Error('Please confirm your email address before signing in.')
    }
    throw new Error('Invalid email or password.')
  }

  // Record last_login_at (best-effort so a blocked PATCH never breaks sign-in)
  try {
    await client
      .from('profiles')
      .update({ last_login_at: new Date().toISOString() })
      .eq('id', data.user.id)
  } catch {
    // ignore non-critical login timestamp failure
  }
}

export async function signUpRequest(
  name: string,
  email: string,
  password: string,
): Promise<SignUpResult> {
  const client = requireClient()
  const { data, error } = await client.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: { name: name.trim() },
      emailRedirectTo: window.location.origin,
    },
  })
  if (error) {
    throw new Error(error.message)
  }
  return { needsEmailConfirmation: !data.session }
}

export async function requestPasswordReset(email: string): Promise<void> {
  const client = requireClient()
  const { error } = await client.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: window.location.origin,
  })
  if (error) {
    throw new Error(error.message)
  }
}

export async function fetchMe(): Promise<AuthUser> {
  const client = requireClient()
  const {
    data: { user },
    error,
  } = await client.auth.getUser()
  if (error || !user) {
    throw new Error('Not signed in.')
  }
  return fetchProfileWithAccess(user.id)
}

export async function logoutRequest(): Promise<void> {
  if (!supabase) return
  try {
    await supabase.auth.signOut({ scope: 'local' })
  } catch {
    // ignore cleanup failures
  }
}

export async function logoutAllRequest(): Promise<void> {
  if (!supabase) return
  try {
    await supabase.auth.signOut({ scope: 'global' })
  } catch {
    // ignore cleanup failures
  }
}

export async function changePasswordRequest(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const client = requireClient()
  const {
    data: { user },
  } = await client.auth.getUser()
  if (!user?.email) {
    throw new Error('Your session has expired. Please sign in again.')
  }

  // Re-verify the current password before changing it.
  const { error: checkErr } = await client.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  })
  if (checkErr) {
    throw new Error('Current password is incorrect.')
  }

  const { error } = await client.auth.updateUser({ password: newPassword })
  if (error) {
    throw new Error(error.message)
  }

  // Sign out other devices while keeping the current session active.
  try {
    await client.auth.signOut({ scope: 'others' })
  } catch {
    // ignore if scope not supported on project plan
  }
}

/** Restores the session on page load from Supabase's persisted session. */
export async function restoreSession(): Promise<AuthUser | null> {
  if (!supabase) return null
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session?.user) return null
  try {
    return await fetchProfileWithAccess(session.user.id)
  } catch {
    await supabase.auth.signOut().catch(() => undefined)
    return null
  }
}
