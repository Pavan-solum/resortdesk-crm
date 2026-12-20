import { apiRequest, setAccessToken, tryRefresh } from './http'

export interface AuthUser {
  id: string
  email: string
  name: string
  role: { id: string; code: string; name: string }
  access: string[]
}

export async function loginRequest(email: string, password: string): Promise<string> {
  const deviceName = typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 150) : 'Web Browser'
  const data = await apiRequest<{ accessToken: string }>('/auth/login', {
    method: 'POST',
    auth: false,
    body: { email, password, deviceName, platform: 'Web' },
  })
  setAccessToken(data.accessToken)
  return data.accessToken
}

export function fetchMe(): Promise<AuthUser> {
  return apiRequest<AuthUser>('/auth/me')
}

export async function logoutRequest(): Promise<void> {
  try {
    await apiRequest<null>('/auth/logout', { method: 'POST', body: {}, retryOn401: false })
  } catch {
    // Local cleanup still happens in the auth provider even if the call fails.
  } finally {
    setAccessToken(null)
  }
}

export async function logoutAllRequest(): Promise<void> {
  try {
    await apiRequest<null>('/auth/logout-all', { method: 'POST', body: {}, retryOn401: false })
  } catch {
    // ignore – local cleanup below
  } finally {
    setAccessToken(null)
  }
}

export async function changePasswordRequest(
  currentPassword: string,
  newPassword: string,
): Promise<string> {
  const data = await apiRequest<{ accessToken: string }>('/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
    retryOn401: false,
  })
  setAccessToken(data.accessToken)
  return data.accessToken
}

/** Restores the session on page load using the HttpOnly refresh cookie. */
export async function restoreSession(): Promise<AuthUser | null> {
  const token = await tryRefresh()
  if (!token) return null
  try {
    return await fetchMe()
  } catch {
    setAccessToken(null)
    return null
  }
}
