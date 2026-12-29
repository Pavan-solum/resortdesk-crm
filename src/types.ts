export type LeadSource = 'excel' | 'call' | 'whatsapp'
export type LeadStatus = 'new' | 'contacted' | 'quotation' | 'booked' | 'lost'

export interface LeadNote {
  id: string
  text: string
  createdAt: string
}

export interface Lead {
  id: string
  phone: string
  name: string
  notes: string
  /** Preferred visit / check-in date as yyyy-MM-dd when possible */
  visitDate: string
  purpose: string
  /** Number of stay days */
  days: number | null
  /** Number of people / guests */
  people: number | null
  source: LeadSource
  status: LeadStatus
  assigneeId: string
  followUpAt: string | null
  createdAt: string
  updatedAt: string
  history: LeadNote[]
}

export type ViewId =
  | 'today'
  | 'leads'
  | 'pipeline'
  | 'calendar'
  | 'import'
  | 'insights'
  | 'users'
  | 'roles'

export interface TeamMember {
  id: string
  name: string
  initials: string
  role: string
}

export const STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  quotation: 'Quotation sent',
  booked: 'Booked',
  lost: 'Lost',
}

export const SOURCE_LABELS: Record<LeadSource, string> = {
  excel: 'Excel',
  call: 'Call',
  whatsapp: 'WhatsApp',
}

export const PIPELINE_ORDER: LeadStatus[] = [
  'new',
  'contacted',
  'quotation',
  'booked',
  'lost',
]

export const WHATSAPP_TEMPLATES = [
  {
    id: 'greeting',
    label: 'Greeting',
    text: 'Hello! Thanks for enquiring with us. How can we help plan your stay?',
  },
  {
    id: 'quote',
    label: 'Share quote',
    text: 'Sharing the quotation for your preferred dates. Happy to adjust rooms or meal plan if needed.',
  },
  {
    id: 'followup',
    label: 'Gentle follow-up',
    text: 'Just checking in on your enquiry — would you like us to hold availability for your dates?',
  },
  {
    id: 'confirm',
    label: 'Booking confirm',
    text: 'Great news — your booking is confirmed. We look forward to hosting you!',
  },
] as const
