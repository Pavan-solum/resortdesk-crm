/** Normalize phone for duplicate checks — digits only, prefer last 10 for local mobiles. */
export function normalizePhone(raw: string): string {
  const digits = raw.trim().replace(/\D/g, '')
  if (!digits) return ''
  if (digits.length > 10) return digits.slice(-10)
  return digits
}

export function formatPhone(raw: string): string {
  const digits = normalizePhone(raw)
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`
  }
  if (!digits) return raw.trim() || '—'
  return `+${digits}`
}

export function whatsappLink(phone: string, message?: string): string {
  const digits = phone.replace(/\D/g, '')
  const withCountry = digits.length === 10 ? `91${digits}` : digits
  const base = `https://wa.me/${withCountry}`
  if (!message?.trim()) return base
  return `${base}?text=${encodeURIComponent(message.trim())}`
}

export function telLink(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  const withCountry = digits.length === 10 ? `+91${digits}` : `+${digits}`
  return `tel:${withCountry}`
}
