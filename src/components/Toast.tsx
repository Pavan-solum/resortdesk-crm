import { useEffect } from 'react'

interface ToastProps {
  message: string
  onDone: () => void
}

export function Toast({ message, onDone }: ToastProps) {
  useEffect(() => {
    const t = window.setTimeout(onDone, 2800)
    return () => window.clearTimeout(t)
  }, [message, onDone])

  return <div className="toast" role="status">{message}</div>
}
