import type { CSSProperties, MouseEvent } from 'react'
import { MessageCircle, Phone } from 'lucide-react'
import type { SafeUser } from '../auth/types'
import type { Lead } from '../types'
import { SOURCE_LABELS, STATUS_LABELS } from '../types'
import { followUpLabel, isOverdue } from '../utils/dates'
import { formatPhone, telLink, whatsappLink } from '../utils/phone'
import { visitSummary } from '../utils/visit'

interface LeadCardProps {
  lead: Lead
  users: SafeUser[]
  onOpen: (id: string) => void
  style?: CSSProperties
  showAssignee?: boolean
}

export function LeadCard({ lead, users, onOpen, style, showAssignee = true }: LeadCardProps) {
  const overdue = isOverdue(lead.followUpAt)
  const displayName = lead.name.trim() || 'Unnamed enquiry'
  const assignee = users.find((s) => s.id === lead.assigneeId)

  function stop(e: MouseEvent) {
    e.stopPropagation()
  }

  return (
    <div
      className={`lead-card${overdue ? ' overdue' : ''}`}
      style={style}
      role="button"
      tabIndex={0}
      onClick={() => onOpen(lead.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen(lead.id)
        }
      }}
    >
      <div className="lead-main">
        <div className="lead-title-row">
          <span className="lead-name">{displayName}</span>
          {showAssignee && assignee ? (
            <span className="chip assignee-chip" title={assignee.name}>
              {assignee.initials}
            </span>
          ) : null}
        </div>
        <div className="lead-phone">{formatPhone(lead.phone)}</div>
        <div className="lead-meta">
          <span className={`chip status-${lead.status}`}>{STATUS_LABELS[lead.status]}</span>
          <span className="chip">{SOURCE_LABELS[lead.source]}</span>
          {lead.followUpAt && (
            <span className={`chip ${overdue ? 'overdue' : 'due'}`}>
              {followUpLabel(lead.followUpAt)}
            </span>
          )}
        </div>
        {visitSummary(lead) ? (
          <p className="lead-visit">{visitSummary(lead)}</p>
        ) : null}
        {lead.notes ? <p className="lead-notes">{lead.notes}</p> : null}
      </div>
      <div className="lead-actions-preview">
        <a
          className="btn btn-secondary btn-icon"
          href={telLink(lead.phone)}
          aria-label={`Call ${displayName}`}
          title="Call"
          onClick={stop}
        >
          <Phone size={16} />
        </a>
        <a
          className="btn btn-secondary btn-icon"
          href={whatsappLink(
            lead.phone,
            `Hello${lead.name ? ` ${lead.name.split(' ')[0]}` : ''}! Thanks for enquiring with us.`,
          )}
          target="_blank"
          rel="noreferrer"
          aria-label={`WhatsApp ${displayName}`}
          title="WhatsApp"
          onClick={stop}
        >
          <MessageCircle size={16} />
        </a>
      </div>
    </div>
  )
}
