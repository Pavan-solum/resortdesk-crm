import { useState } from 'react'
import { Phone, X } from 'lucide-react'
import type { LeadSource } from '../types'
import { PURPOSE_OPTIONS } from '../utils/visit'

interface AddEnquiryModalProps {
  onClose: () => void
  onSave: (input: {
    phone: string
    name?: string
    notes?: string
    visitDate?: string
    purpose?: string
    days?: number | null
    people?: number | null
    source: LeadSource
  }) => void | Promise<void>
}

export function AddEnquiryModal({ onClose, onSave }: AddEnquiryModalProps) {
  const [phone, setPhone] = useState('')
  const [name, setName] = useState('')
  const [notes, setNotes] = useState('')
  const [visitDate, setVisitDate] = useState('')
  const [purpose, setPurpose] = useState('')
  const [days, setDays] = useState('')
  const [people, setPeople] = useState('')
  const [source, setSource] = useState<LeadSource>('call')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (saving) return
    setError('')
    setSaving(true)
    try {
      await onSave({
        phone,
        name,
        notes,
        visitDate,
        purpose,
        days: days ? Number(days) : null,
        people: people ? Number(people) : null,
        source,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save enquiry')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="overlay" onClick={onClose} role="presentation">
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-enquiry-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-grab" />
        <div className="sheet-head">
          <div>
            <h2 id="add-enquiry-title">Add enquiry</h2>
            <p>Phone is enough — visit details can come later.</p>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form className="form-grid" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="enquiry-phone">Phone *</label>
            <input
              id="enquiry-phone"
              type="tel"
              inputMode="tel"
              placeholder="98765 43210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              autoFocus
              required
            />
          </div>

          <div className="field">
            <label>Source</label>
            <div className="source-toggle">
              <button
                type="button"
                className={`source-option${source === 'call' ? ' active' : ''}`}
                onClick={() => setSource('call')}
              >
                <Phone size={16} /> Call
              </button>
              <button
                type="button"
                className={`source-option${source === 'whatsapp' ? ' active' : ''}`}
                onClick={() => setSource('whatsapp')}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
                WhatsApp
              </button>
            </div>
          </div>

          <div className="field">
            <label htmlFor="enquiry-name">Name (optional)</label>
            <input
              id="enquiry-name"
              type="text"
              placeholder="Guest name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="visit-grid">
            <div className="field">
              <label htmlFor="enquiry-date">Visit date</label>
              <input
                id="enquiry-date"
                type="date"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="enquiry-purpose">Purpose of visit</label>
              <select
                id="enquiry-purpose"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
              >
                <option value="">Select purpose…</option>
                {PURPOSE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="enquiry-days">Number of days</label>
              <input
                id="enquiry-days"
                type="number"
                min={1}
                inputMode="numeric"
                placeholder="e.g. 3"
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="enquiry-people">Number of people</label>
              <input
                id="enquiry-people"
                type="number"
                min={1}
                inputMode="numeric"
                placeholder="e.g. 4"
                value={people}
                onChange={(e) => setPeople(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="enquiry-notes">Notes (optional)</label>
            <textarea
              id="enquiry-notes"
              placeholder="Room type, meal plan, special requests…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {error ? <p className="error-text">{error}</p> : null}

          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save enquiry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
