import { useCallback, useEffect, useState } from 'react'
import { listUsers, type UserDto } from '../lib/adminApi'

/** Loads the active users list (requires users.read access). */
export function useUsers(enabled: boolean) {
  const [users, setUsers] = useState<UserDto[]>([])
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!enabled) {
      setUsers([])
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const data = await listUsers(false)
      setUsers(data)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load users.')
    } finally {
      setLoading(false)
    }
  }, [enabled])

  useEffect(() => {
    void load()
  }, [load])

  return { users, loading, error, refetch: load }
}
