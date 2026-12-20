import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Renders modal overlays into document.body so position: fixed is always
 * relative to the viewport (sections use CSS animations with transforms).
 */
export function Modal({ children }: { children: ReactNode }) {
  return createPortal(children, document.body)
}
