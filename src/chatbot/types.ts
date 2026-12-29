import type { Lead, LeadSource, LeadStatus, TeamMember } from '../types'

export interface LeadDraft {
  phone: string
  name: string
  notes: string
  visitDate: string
  purpose: string
  days: number | null
  people: number | null
  source: LeadSource
  isDuplicate: boolean
  detectedFields: string[]
}

export interface WhatsAppDraft {
  leadId: string
  leadName: string
  phone: string
  toneLabel: string
  message: string
}

export type CopilotAction =
  | {
      kind: 'add_note'
      leadId: string
      leadName: string
      text: string
      summary: string
    }
  | {
      kind: 'set_status'
      leadId: string
      leadName: string
      status: LeadStatus
      summary: string
    }
  | {
      kind: 'schedule_followup'
      leadId: string
      leadName: string
      followUpAt: string
      label: string
      summary: string
    }
  | {
      kind: 'bulk_snooze'
      leadIds: string[]
      followUpAt: string
      label: string
      summary: string
    }
  | {
      kind: 'assign_lead'
      leadId: string
      leadName: string
      assigneeId: string
      assigneeName: string
      summary: string
    }

export interface InsightMetric {
  label: string
  value: string
  percent?: number
  tone?: 'teal' | 'amber' | 'rose' | 'neutral'
}

export interface InsightCard {
  title: string
  subtitle?: string
  metrics: InsightMetric[]
}

export interface BriefingStat {
  label: string
  value: number
  tone: 'rose' | 'amber' | 'teal' | 'neutral'
  prompt: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'bot'
  text: string
  createdAt: string
  briefingStats?: BriefingStat[]
  leads?: Lead[]
  leadDraft?: LeadDraft
  whatsappDraft?: WhatsAppDraft
  action?: CopilotAction
  actionState?: 'pending' | 'done' | 'cancelled' | 'error'
  actionMessage?: string
  insight?: InsightCard
  suggestions?: string[]
}

export interface BotContext {
  leads: Lead[]
  phoneSet: Set<string>
  team: TeamMember[]
  currentUserId: string
  currentUserName: string
  canWriteLeads: boolean
  canReadInsights: boolean
  canReadUsers: boolean
  stats: {
    open: number
    due: number
    booked: number
    lost: number
    winRate: number
    myDue: number
  }
  insights: {
    bySource: Record<LeadSource, number>
    byStatus: Record<LeadStatus, number>
    staffStats: Array<{
      id: string
      name: string
      initials: string
      role: string
      open: number
      booked: number
      due: number
    }>
  }
}

export interface BotResponse {
  text: string
  briefingStats?: BriefingStat[]
  leads?: Lead[]
  leadDraft?: LeadDraft
  whatsappDraft?: WhatsAppDraft
  action?: CopilotAction
  insight?: InsightCard
  suggestions?: string[]
}
