/**
 * Tiny fetch wrapper for the ResortDesk CRM API.
 *
 * - Keeps the access token in memory only (never localStorage).
 * - Sends the HttpOnly auth cookies with every request (`credentials: 'include'`).
 * - On a 401 it performs a single-flight refresh (GET /auth/csrf -> POST /auth/refresh)
 *   and retries the original request once.
 */

const API_BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:4000').replace(/\/+$/, '')
export const API_PREFIX = `${API_BASE}/api/v1`

export class ApiError extends Error {
  status: number
  code: string

  constructor(message: string, status: number, code: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

let accessToken: string | null = null
let onSessionExpired: (() => void) | null = null

export function setAccessToken(token: string | null): void {
  accessToken = token
}

export function getAccessToken(): string | null {
  return accessToken
}

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpired = handler
}

interface Envelope<T> {
  status: number
  success: boolean
  message: string
  data: T
  error_code?: string
}

async function readEnvelope<T>(res: Response): Promise<T> {
  let payload: Envelope<T> | null = null
  try {
    payload = (await res.json()) as Envelope<T>
  } catch {
    payload = null
  }
  if (!res.ok || !payload || payload.success === false) {
    const message = payload?.message || `Request failed (${res.status}). Please try again.`
    throw new ApiError(message, res.status, payload?.error_code ?? 'UNKNOWN')
  }
  return payload.data
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  /** Attach the bearer token and allow the 401 -> refresh -> retry flow. Default true. */
  auth?: boolean
  retryOn401?: boolean
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true, retryOn401 = true } = options
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`

  let res: Response
  try {
    res = await fetch(`${API_PREFIX}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0, 'NETWORK_ERROR')
  }

  if (res.status === 401 && auth && retryOn401) {
    const refreshed = await tryRefresh()
    if (refreshed) {
      try {
        return await apiRequest<T>(path, { ...options, retryOn401: false })
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) onSessionExpired?.()
        throw err
      }
    }
    onSessionExpired?.()
  }

  return readEnvelope<T>(res)
}

let refreshPromise: Promise<string | null> | null = null

/**
 * Calls GET /auth/csrf then POST /auth/refresh using the HttpOnly cookies.
 * Returns a fresh access token, or null when the session is not valid.
 * Concurrent callers share the same in-flight promise.
 */
export function tryRefresh(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const csrfRes = await fetch(`${API_PREFIX}/auth/csrf`, { credentials: 'include' })
        const csrfPayload = (await csrfRes.json().catch(() => null)) as Envelope<{ csrfToken: string }> | null
        const csrfToken = csrfPayload?.data?.csrfToken
        if (!csrfRes.ok || !csrfToken) return null

        const res = await fetch(`${API_PREFIX}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
          body: '{}',
        })
        const payload = (await res.json().catch(() => null)) as Envelope<{ accessToken: string }> | null
        const token = payload?.data?.accessToken
        if (!res.ok || !payload?.success || !token) return null
        accessToken = token
        return token
      } catch {
        return null
      } finally {
        refreshPromise = null
      }
    })()
  }
  return refreshPromise
}
