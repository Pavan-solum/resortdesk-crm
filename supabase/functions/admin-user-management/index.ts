// Supabase Edge Function: admin-user-management
// Server-side privileged user operations using SUPABASE_SERVICE_ROLE_KEY.
// Supports:
//   - action: 'create_user'    { email, name, password, roleId }
//   - action: 'update_user'    { userId, name?, roleId?, active? }
//   - action: 'reset_password' { userId, newPassword }
//
// Deploy:
//   supabase functions deploy admin-user-management

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function validatePassword(password: string): string | null {
  if (password.length < 8) return 'Password must be at least 8 characters.'
  if (!/[A-Za-z]/.test(password)) return 'Password must include at least one letter.'
  if (!/\d/.test(password)) return 'Password must include at least one number.'
  return null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' })

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return json(500, { error: 'Missing Supabase function environment variables' })
  }

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json(401, { error: 'Missing Authorization header' })

  // Verify caller identity with their JWT
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  })
  const {
    data: { user: caller },
    error: callerError,
  } = await userClient.auth.getUser()
  if (callerError || !caller) {
    return json(401, { error: 'Invalid or expired session' })
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  // Confirm caller is active and holds `users.write` access
  const { data: callerProfile } = await adminClient
    .from('profiles')
    .select('id, active, role_id')
    .eq('id', caller.id)
    .single()

  if (!callerProfile?.active) {
    return json(403, { error: 'Account is inactive' })
  }

  const { data: grant } = await adminClient
    .from('role_access')
    .select('access!inner(code)')
    .eq('role_id', callerProfile.role_id)
    .eq('access.code', 'users.write')
    .maybeSingle()

  if (!grant) {
    return json(403, { error: 'Permission denied: users.write access required' })
  }

  let payload: Record<string, unknown>
  try {
    payload = (await req.json()) as Record<string, unknown>
  } catch {
    return json(400, { error: 'Invalid JSON request body' })
  }

  const action = String(payload.action ?? '')

  if (action === 'create_user') {
    const name = String(payload.name ?? '').trim()
    const email = String(payload.email ?? '').trim().toLowerCase()
    const password = String(payload.password ?? '')
    const roleId = String(payload.roleId ?? '')

    if (name.length < 2) return json(400, { error: 'Full name must be at least 2 characters.' })
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return json(400, { error: 'Please enter a valid email address.' })
    }
    if (!roleId) return json(400, { error: 'Please select a role.' })
    const pwErr = validatePassword(password)
    if (pwErr) return json(400, { error: pwErr })

    const { data: role } = await adminClient
      .from('roles')
      .select('id, code, name')
      .eq('id', roleId)
      .single()
    if (!role) return json(400, { error: 'Selected role does not exist.' })

    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name },
    })
    if (createErr || !created.user) {
      return json(400, { error: createErr?.message ?? 'Could not create user.' })
    }

    const { data: profile, error: updateErr } = await adminClient
      .from('profiles')
      .update({ name, role_id: role.id, active: true })
      .eq('id', created.user.id)
      .select('id, email, name, active, last_login_at, created_at, updated_at, role:roles(id, code, name)')
      .single()

    if (updateErr) {
      return json(500, { error: updateErr.message })
    }

    return json(201, { user: profile })
  }

  if (action === 'update_user') {
    const userId = String(payload.userId ?? '')
    if (!userId) return json(400, { error: 'userId is required' })

    const patch: Record<string, unknown> = {}
    if (payload.name !== undefined) {
      const name = String(payload.name).trim()
      if (name.length < 2) return json(400, { error: 'Full name must be at least 2 characters.' })
      patch.name = name
    }
    if (payload.roleId !== undefined) {
      const roleId = String(payload.roleId)
      const { data: role } = await adminClient
        .from('roles')
        .select('id')
        .eq('id', roleId)
        .single()
      if (!role) return json(400, { error: 'Selected role does not exist.' })
      patch.role_id = role.id
    }
    if (payload.active !== undefined) {
      const active = Boolean(payload.active)
      if (!active && userId === caller.id) {
        return json(400, { error: 'You cannot deactivate your own account.' })
      }
      patch.active = active
    }

    if (Object.keys(patch).length === 0) {
      return json(400, { error: 'No fields provided to update.' })
    }

    const { data: updated, error: updErr } = await adminClient
      .from('profiles')
      .update(patch)
      .eq('id', userId)
      .select('id, email, name, active, last_login_at, created_at, updated_at, role:roles(id, code, name)')
      .single()

    if (updErr) {
      return json(400, { error: updErr.message })
    }

    return json(200, { user: updated })
  }

  if (action === 'reset_password') {
    const userId = String(payload.userId ?? '')
    const newPassword = String(payload.newPassword ?? '')
    if (!userId) return json(400, { error: 'userId is required' })
    const pwErr = validatePassword(newPassword)
    if (pwErr) return json(400, { error: pwErr })

    const { error } = await adminClient.auth.admin.updateUserById(userId, {
      password: newPassword,
    })
    if (error) return json(400, { error: error.message })
    return json(200, { ok: true })
  }

  return json(400, { error: `Unknown action: ${action}` })
})
