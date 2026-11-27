import type { Lead, LeadStatus } from '../types'
import { PIPELINE_ORDER, STATUS_LABELS } from '../types'
import { formatPhone } from '../utils/phone'

interface PipelineViewProps {
  leads: Lead[]
  onOpen: (id: string) => void
}

export function PipelineView({ leads, onOpen }: PipelineViewProps) {
  const byStatus = PIPELINE_ORDER.reduce(
    (acc, status) => {
      acc[status] = leads.filter((l) => l.status === status)
      return acc
    },
    {} as Record<LeadStatus, Lead[]>,
  )

  return (
    <div className="pipeline">
      {PIPELINE_ORDER.map((status) => (
        <div key={status} className="pipeline-col">
          <div className="pipeline-col-head">
            <h3>{STATUS_LABELS[status]}</h3>
            <span>{byStatus[status].length}</span>
          </div>
          {byStatus[status].length === 0 ? (
            <div className="empty-state" style={{ padding: '1.25rem 0.75rem' }}>
              <p style={{ margin: 0 }}>No leads</p>
            </div>
          ) : (
            byStatus[status].map((lead) => (
              <button
                key={lead.id}
                type="button"
                className="pipeline-card"
                onClick={() => onOpen(lead.id)}
              >
                <strong>{lead.name.trim() || 'Unnamed enquiry'}</strong>
                <span>{formatPhone(lead.phone)}</span>
              </button>
            ))
          )}
        </div>
      ))}
    </div>
  )
}
