import { differenceInHours, parseISO } from 'date-fns'
import type { Lead, LeadStatus, TeamMember } from '../types'
import { PIPELINE_ORDER, SOURCE_LABELS, STATUS_LABELS } from '../types'
import { isDueToday, isOverdue, snoozeInDays, snoozeTomorrowMorning } from '../utils/dates'
import { normalizePhone } from '../utils/phone'
import { formatVisitDate, visitSummary } from '../utils/visit'
import { extractPhone, parseLeadFromText } from './parser'
import type { BotContext, BotResponse, InsightMetric, WhatsAppDraft } from './types'

const STATUS_ALIASES: Array<{ status: LeadStatus; patterns: RegExp[] }> = [
  { status: 'quotation', patterns: [/\b(quotation\s*sent|quotation|quote\s*sent|quoted|quote)\b/i] },
  { status: 'contacted', patterns: [/\b(contacted|called|spoke|reached\s*out)\b/i] },
  { status: 'booked', patterns: [/\b(booked|confirmed|confirm|won|closed\s*won)\b/i] },
  { status: 'lost', patterns: [/\b(lost|cancelled|cancel|dropped|not\s*interested|closed\s*lost)\b/i] },
  { status: 'new', patterns: [/\bnew\b/i] },
]

function isOpen(lead: Lead): boolean {
  return lead.status !== 'booked' && lead.status !== 'lost'
}

function findLeadInText(text: string, leads: Lead[]): Lead | undefined {
  const phone = extractPhone(text)
  if (phone) {
    const byPhone = leads.find((l) => normalizePhone(l.phone) === phone)
    if (byPhone) return byPhone
  }

  const lower = text.toLowerCase()
  const named = leads.filter((l) => l.name.trim().length >= 2)
  // Full name match first (longest wins)
  const fullMatches = named
    .filter((l) => lower.includes(l.name.trim().toLowerCase()))
    .sort((a, b) => b.name.length - a.name.length)
  if (fullMatches.length > 0) return fullMatches[0]

  // First-name word-boundary match
  for (const lead of named) {
    const first = lead.name.trim().split(/\s+/)[0].toLowerCase()
    if (first.length >= 3 && new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text)) {
      return lead
    }
  }
  return undefined
}

function findTeamMemberInText(text: string, team: TeamMember[]): TeamMember | undefined {
  const lower = text.toLowerCase()
  const full = team
    .filter((m) => lower.includes(m.name.trim().toLowerCase()))
    .sort((a, b) => b.name.length - a.name.length)
  if (full.length > 0) return full[0]
  for (const m of team) {
    const first = m.name.trim().split(/\s+/)[0].toLowerCase()
    if (first.length >= 3 && new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text)) {
      return m
    }
  }
  return undefined
}

function parseStatus(text: string): LeadStatus | null {
  for (const entry of STATUS_ALIASES) {
    if (entry.patterns.some((re) => re.test(text))) return entry.status
  }
  return null
}

function hoursSince(iso: string): number {
  try {
    return Math.max(0, differenceInHours(new Date(), parseISO(iso)))
  } catch {
    return 0
  }
}

function buildWhatsAppDraft(lead: Lead, requestedTone?: string): WhatsAppDraft {
  const firstName = lead.name.trim() ? ` ${lead.name.trim().split(/\s+/)[0]}` : ''
  const details: string[] = []
  if (lead.visitDate) details.push(`check-in on ${formatVisitDate(lead.visitDate)}`)
  if (lead.days) details.push(`${lead.days} day${lead.days === 1 ? '' : 's'}`)
  if (lead.people) details.push(`${lead.people} guest${lead.people === 1 ? '' : 's'}`)
  const purposeSuffix = lead.purpose ? ` (${lead.purpose})` : ''

  const detailClause =
    details.length > 0
      ? ` for your ${details.join(', ')}${purposeSuffix}`
      : purposeSuffix
        ? ` for your${purposeSuffix} enquiry`
        : ''
  const noteHint =
    lead.notes && lead.notes.length <= 90 && !lead.notes.includes('\n')
      ? ` We noted your preference: "${lead.notes.trim()}".`
      : ''

  const tone = requestedTone?.toLowerCase() ?? ''
  let toneLabel = 'Smart follow-up'
  let message = ''

  if (tone.includes('confirm') || lead.status === 'booked') {
    toneLabel = 'Booking confirmation'
    message = `Hello${firstName}! Great news — your stay${detailClause} is confirmed.${noteHint} Please let us know your expected arrival time. We look forward to hosting you!`
  } else if (tone.includes('quote') || lead.status === 'contacted') {
    toneLabel = 'Share quotation'
    message = `Hello${firstName}! Sharing our quotation${detailClause}.${noteHint} Happy to adjust room options or meal plans to fit your budget — would you like to review the details?`
  } else if (tone.includes('greet') || tone.includes('intro') || lead.status === 'new') {
    toneLabel = 'Warm greeting'
    message = `Hello${firstName}! Thanks for enquiring with us${detailClause}.${noteHint} Would you like us to share availability and tariff options?`
  } else {
    toneLabel = 'Quotation follow-up'
    message = `Hello${firstName}! Just checking in on the quotation we sent${detailClause}. Would you like us to hold availability while you decide?`
  }

  return {
    leadId: lead.id,
    leadName: lead.name.trim() || 'Unnamed enquiry',
    phone: lead.phone,
    toneLabel,
    message,
  }
}

export function getDefaultSuggestions(ctx: BotContext): string[] {
  const base = [
    'Morning briefing',
    'Show overdue leads',
    'Stuck in quotation',
    'Draft WhatsApp',
  ]
  if (ctx.canReadInsights) {
    base.push('Team workload', 'Conversion & best source')
  }
  return base
}

function priorityScore(lead: Lead): number {
  let score = 0
  if (isOverdue(lead.followUpAt)) score += 100
  if (lead.status === 'quotation') score += 35
  if (lead.people && lead.people >= 10) score += 25
  else if (lead.people && lead.people >= 6) score += 12
  if (lead.visitDate) {
    const daysAway = differenceInHours(parseISO(`${lead.visitDate}T00:00:00`), new Date()) / 24
    if (daysAway >= 0 && daysAway <= 7) score += 40
    else if (daysAway > 7 && daysAway <= 30) score += 20
  }
  score += Math.min(30, hoursSince(lead.updatedAt) / 4)
  return score
}

export function buildMorningBriefing(ctx: BotContext): BotResponse {
  const openLeads = ctx.leads.filter(isOpen)
  const overdue = openLeads
    .filter((l) => isOverdue(l.followUpAt))
    .sort((a, b) => priorityScore(b) - priorityScore(a))
  const dueToday = openLeads
    .filter((l) => isDueToday(l.followUpAt))
    .sort((a, b) => priorityScore(b) - priorityScore(a))
  const stuckQuotes = openLeads.filter(
    (l) => l.status === 'quotation' && hoursSince(l.updatedAt) >= 48,
  )

  const firstName = ctx.currentUserName.split(/\s+/)[0] || 'there'

  const briefingStats = [
    {
      label: 'Overdue',
      value: overdue.length,
      tone: 'rose' as const,
      prompt: 'Show overdue leads',
    },
    {
      label: 'Due today',
      value: dueToday.length,
      tone: 'amber' as const,
      prompt: 'Show due today',
    },
    {
      label: 'Stuck 48h+',
      value: stuckQuotes.length,
      tone: 'teal' as const,
      prompt: 'Stuck in quotation',
    },
    {
      label: 'Open',
      value: openLeads.length,
      tone: 'neutral' as const,
      prompt: 'Show open leads',
    },
  ]

  const top = [...overdue, ...dueToday, ...stuckQuotes].filter(
    (lead, idx, arr) => arr.findIndex((x) => x.id === lead.id) === idx,
  ).slice(0, 5)

  const action =
    ctx.canWriteLeads && overdue.length > 0
      ? {
          kind: 'bulk_snooze' as const,
          leadIds: overdue.map((l) => l.id),
          followUpAt: snoozeTomorrowMorning(10),
          label: 'Tomorrow 10 AM',
          summary: `Reschedule ${overdue.length} overdue lead${overdue.length === 1 ? '' : 's'} to tomorrow at 10:00 AM`,
        }
      : undefined

  return {
    text:
      top.length > 0
        ? `Good day, **${firstName}**! Tap any tile above to filter, or start with your highest-priority follow-ups below:`
        : `Good day, **${firstName}**! You're completely caught up — paste a WhatsApp enquiry below anytime to create a lead.`,
    briefingStats,
    leads: top,
    action,
    suggestions: ['Stuck in quotation', 'Draft WhatsApp', ...(ctx.canReadInsights ? ['Team workload'] : [])],
  }
}

function handleAdminInsights(text: string, ctx: BotContext): BotResponse | null {
  const lower = text.toLowerCase()
  const asksTeam = /\b(team\s*workload|workload|staff|leaderboard|who\s+has\s+(?:the\s+)?most|who\s+booked|top\s+performer|agent\s+stats)\b/.test(lower)
  const asksBottleneck = /\b(bottleneck|losing|lost\s+leads?|funnel|pipeline\s+mix|drop\s*off|conversion\s+stage)\b/.test(lower)
  const asksSource = /\b(best\s+source|top\s+source|lead\s+sources?|source\s+comparison|whatsapp\s+vs|excel\s+vs|call\s+vs|conversion\s*rate|win\s*rate|insights?\s*summary)\b/.test(lower)

  if (!asksTeam && !asksBottleneck && !asksSource) return null

  if (!ctx.canReadInsights) {
    return {
      text: 'Team insights require `insights.read` access. Ask an Admin to enable it for your role, or ask me about your own overdue leads and follow-ups.',
      suggestions: ['Morning briefing', 'Show overdue leads', 'Draft WhatsApp'],
    }
  }

  if (asksTeam) {
    const sorted = [...ctx.insights.staffStats].sort((a, b) => b.due - a.due || b.open - a.open)
    const maxOpen = Math.max(1, ...sorted.map((s) => s.open + s.booked))
    const metrics: InsightMetric[] = sorted.map((s) => ({
      label: s.name,
      value: `${s.open} open · ${s.due} due · ${s.booked} booked`,
      percent: Math.round(((s.open + s.booked) / maxOpen) * 100),
      tone: s.due >= 3 ? 'rose' : s.due > 0 ? 'amber' : 'teal',
    }))
    const topOverdue = sorted[0]
    return {
      text: topOverdue
        ? `${topOverdue.name} currently has the heaviest queue (${topOverdue.due} due, ${topOverdue.open} open).`
        : 'No team workload data yet.',
      insight: {
        title: 'Team workload',
        subtitle: `${sorted.length} team member${sorted.length === 1 ? '' : 's'}`,
        metrics,
      },
      suggestions: ['Conversion & best source', 'Pipeline bottleneck', 'Morning briefing'],
    }
  }

  if (asksBottleneck) {
    const total = Math.max(1, ctx.leads.length)
    const metrics: InsightMetric[] = PIPELINE_ORDER.map((status) => ({
      label: STATUS_LABELS[status],
      value: `${ctx.insights.byStatus[status]} (${Math.round((ctx.insights.byStatus[status] / total) * 100)}%)`,
      percent: Math.round((ctx.insights.byStatus[status] / total) * 100),
      tone: status === 'booked' ? 'teal' : status === 'lost' ? 'rose' : status === 'quotation' ? 'amber' : 'neutral',
    }))
    const openStages = (['new', 'contacted', 'quotation'] as LeadStatus[]).sort(
      (a, b) => ctx.insights.byStatus[b] - ctx.insights.byStatus[a],
    )
    const biggest = openStages[0]
    return {
      text: `Biggest open stage is **${STATUS_LABELS[biggest]}** with ${ctx.insights.byStatus[biggest]} lead${ctx.insights.byStatus[biggest] === 1 ? '' : 's'}. Overall win rate is ${ctx.stats.winRate}% (${ctx.stats.booked} booked, ${ctx.stats.lost} lost).`,
      insight: {
        title: 'Pipeline breakdown',
        subtitle: `${ctx.leads.length} total enquiries`,
        metrics,
      },
      suggestions: ['Team workload', 'Conversion & best source', 'Stuck in quotation'],
    }
  }

  // Source comparison & win rate
  const sources = (['whatsapp', 'call', 'excel'] as const).map((src) => {
    const list = ctx.leads.filter((l) => l.source === src)
    const booked = list.filter((l) => l.status === 'booked').length
    const lost = list.filter((l) => l.status === 'lost').length
    const closed = booked + lost
    const rate = closed === 0 ? 0 : Math.round((booked / closed) * 100)
    return { src, total: list.length, booked, rate }
  })
  const best = [...sources].sort((a, b) => b.booked - a.booked || b.rate - a.rate)[0]
  const totalLeads = Math.max(1, ctx.leads.length)

  return {
    text:
      best && best.total > 0
        ? `Win rate is **${ctx.stats.winRate}%** overall. Top converting source by bookings is **${SOURCE_LABELS[best.src]}** (${best.booked} booked out of ${best.total}, ${best.rate}% win rate).`
        : 'Add or import leads to see source conversion insights.',
    insight: {
      title: 'Sources & conversion',
      subtitle: `${ctx.stats.booked} booked · ${ctx.stats.lost} lost · ${ctx.stats.winRate}% win rate`,
      metrics: sources.map((s) => ({
        label: SOURCE_LABELS[s.src],
        value: `${s.total} leads · ${s.booked} booked (${s.rate}%)`,
        percent: Math.round((s.total / totalLeads) * 100),
        tone: s.src === best?.src ? 'teal' : 'neutral',
      })),
    },
    suggestions: ['Team workload', 'Pipeline bottleneck', 'Morning briefing'],
  }
}

export function handleUserMessage(rawText: string, ctx: BotContext): BotResponse {
  const text = rawText.trim()
  const lower = text.toLowerCase()

  if (!text) {
    return { text: 'Type a question, command, or paste a guest WhatsApp message.', suggestions: getDefaultSuggestions(ctx) }
  }

  // Greeting / Help
  if (/^(hi|hello|hey|help|\?|what can you do|menu|commands)\b/.test(lower) && !extractPhone(text)) {
    const lines = [
      'Here’s what I can help you with:',
      '• **Morning briefing** — prioritized overdue, due today & stuck quotes',
      '• **Search & filter** — e.g. *"Show overdue leads"*, *"Corporate 10+ guests"*, *"From WhatsApp"*',
      '• **Draft WhatsApp** — e.g. *"Draft WhatsApp for Rahul"*',
      '• **Paste-to-Lead** — paste any messy WhatsApp text with a phone number',
      '• **Quick actions** — *"Add note on Rahul: wants pool view"*, *"Move Ananya to booked"*, *"Snooze overdue to tomorrow"*',
    ]
    if (ctx.canReadInsights) {
      lines.push('• **Admin insights** — *"Team workload"*, *"Pipeline bottleneck"*, *"Conversion & best source"*')
    }
    return {
      text: lines.join('\n'),
      suggestions: getDefaultSuggestions(ctx),
    }
  }

  // #3 Morning Briefing
  if (/\b(morning\s*brief|briefing|daily\s*digest|focus\s*today|priorit(?:y|ies)|plan\s*my\s*day|what\s+should\s+i\s+(?:do|focus))\b/.test(lower)) {
    return buildMorningBriefing(ctx)
  }

  // #1 Action: Add note ("add note on Rahul: wants lake view" or "note for 9876543210: ...")
  const noteMatch = text.match(/^(?:add\s+)?note\s+(?:on|for|to)\s+([^:]+):\s*(.+)$/i)
  if (noteMatch) {
    if (!ctx.canWriteLeads) {
      return { text: 'You need `leads.write` permission to add notes.' }
    }
    const lead = findLeadInText(noteMatch[1], ctx.leads)
    if (!lead) {
      return {
        text: `I couldn't find a lead matching "${noteMatch[1].trim()}". Try their full name or 10-digit phone number.`,
        suggestions: ['Show overdue leads', 'Morning briefing'],
      }
    }
    const noteText = noteMatch[2].trim()
    return {
      text: `Ready to save this note on **${lead.name.trim() || lead.phone}**:`,
      action: {
        kind: 'add_note',
        leadId: lead.id,
        leadName: lead.name.trim() || lead.phone,
        text: noteText,
        summary: `Add note: "${noteText}"`,
      },
    }
  }

  // #1 Action: Move status ("move Ananya to booked", "mark Rahul as quotation sent")
  if (/^(?:move|mark|set|update|change)\s+/i.test(text) && /\b(to|as)\b/i.test(text)) {
    const afterTarget = text.match(/\b(?:to|as)\s+(.+)$/i)?.[1] ?? ''
    const nextStatus = parseStatus(afterTarget)
    if (nextStatus) {
      if (!ctx.canWriteLeads) {
        return { text: 'You need `leads.write` permission to update lead statuses.' }
      }
      const lead = findLeadInText(text, ctx.leads)
      if (!lead) {
        return {
          text: `I couldn't find which lead to mark as **${STATUS_LABELS[nextStatus]}**. Include their name or phone number.`,
          suggestions: ['Show overdue leads'],
        }
      }
      return {
        text: `Confirm moving **${lead.name.trim() || lead.phone}** from *${STATUS_LABELS[lead.status]}* to **${STATUS_LABELS[nextStatus]}**:`,
        action: {
          kind: 'set_status',
          leadId: lead.id,
          leadName: lead.name.trim() || lead.phone,
          status: nextStatus,
          summary: `Mark as ${STATUS_LABELS[nextStatus]}${nextStatus === 'booked' || nextStatus === 'lost' ? ' (clears follow-up)' : ''}`,
        },
      }
    }
  }

  // #1 Action: Reassign lead ("assign Rahul to Arjun")
  if (/^(?:re)?assign\s+/i.test(text) && /\bto\b/i.test(text)) {
    if (!ctx.canWriteLeads) {
      return { text: 'You need `leads.write` permission to assign leads.' }
    }
    const [leadPart, targetPart] = text.split(/\bto\b/i)
    const lead = findLeadInText(leadPart ?? '', ctx.leads)
    const member = findTeamMemberInText(targetPart ?? '', ctx.team)
    if (!lead) {
      return { text: 'I could not identify the lead to reassign. Try: `Assign Rahul to Arjun`.' }
    }
    if (!member) {
      return {
        text: `I couldn't find a team member matching "${(targetPart ?? '').trim()}". Available: ${ctx.team.map((m) => m.name).join(', ')}.`,
      }
    }
    return {
      text: `Confirm reassigning **${lead.name.trim() || lead.phone}** to **${member.name}**:`,
      action: {
        kind: 'assign_lead',
        leadId: lead.id,
        leadName: lead.name.trim() || lead.phone,
        assigneeId: member.id,
        assigneeName: member.name,
        summary: `Assign to ${member.name}`,
      },
    }
  }

  // #1 Action: Snooze / schedule follow-up
  if (/\b(snooze|reschedule|postpone|follow\s*up\s+(?:on|with)|remind\s+me)\b/.test(lower)) {
    if (!ctx.canWriteLeads) {
      return { text: 'You need `leads.write` permission to schedule follow-ups.' }
    }
    const daysMatch = lower.match(/\bin\s+(\d{1,2})\s+days?\b/)
    const followUpAt = daysMatch
      ? snoozeInDays(Number(daysMatch[1]))
      : snoozeTomorrowMorning(10)
    const label = daysMatch
      ? `In ${daysMatch[1]} day${Number(daysMatch[1]) === 1 ? '' : 's'} (10 AM)`
      : 'Tomorrow 10:00 AM'

    if (/\boverdue\b/.test(lower)) {
      const overdueLeads = ctx.leads.filter((l) => isOpen(l) && isOverdue(l.followUpAt))
      if (overdueLeads.length === 0) {
        return { text: 'There are no overdue leads to snooze right now!' }
      }
      return {
        text: `Confirm rescheduling all **${overdueLeads.length}** overdue lead${overdueLeads.length === 1 ? '' : 's'} to **${label}**:`,
        action: {
          kind: 'bulk_snooze',
          leadIds: overdueLeads.map((l) => l.id),
          followUpAt,
          label,
          summary: `Snooze ${overdueLeads.length} overdue leads → ${label}`,
        },
      }
    }

    const lead = findLeadInText(text, ctx.leads)
    if (lead) {
      return {
        text: `Confirm scheduling next follow-up for **${lead.name.trim() || lead.phone}** to **${label}**:`,
        action: {
          kind: 'schedule_followup',
          leadId: lead.id,
          leadName: lead.name.trim() || lead.phone,
          followUpAt,
          label,
          summary: `Schedule follow-up → ${label}`,
        },
      }
    }
  }

  // #1 Personalized WhatsApp Draft Writer
  if (
    /\b(draft|write|reply|compose|template|whatsapp\s+(?:message|msg|draft|reply)|message\s+for)\b/.test(lower) &&
    !extractPhone(text)
  ) {
    const lead = findLeadInText(text, ctx.leads)
    if (lead) {
      const draft = buildWhatsAppDraft(lead, text)
      return {
        text: `Here’s a personalized WhatsApp draft for **${draft.leadName}** (${draft.toneLabel}):`,
        whatsappDraft: draft,
        suggestions: ['Morning briefing', 'Show overdue leads'],
      }
    }
    const suggestionLead =
      ctx.leads.find((l) => isOpen(l) && isOverdue(l.followUpAt)) ??
      ctx.leads.find((l) => isOpen(l))
    if (suggestionLead) {
      const draft = buildWhatsAppDraft(suggestionLead, text)
      return {
        text: `I picked your most urgent open lead (**${draft.leadName}**). Tip: say *"Draft WhatsApp for <name>"* for any specific guest.`,
        whatsappDraft: draft,
      }
    }
    return { text: 'No open leads available to draft a message for yet.' }
  }

  // #2 Paste-to-Lead Extractor (whenever input contains a valid phone number)
  const leadDraft = parseLeadFromText(text, ctx.phoneSet)
  if (leadDraft) {
    if (!ctx.canWriteLeads) {
      return {
        text: `I extracted phone **${leadDraft.phone}**, but your role does not have \`leads.write\` access to create enquiries.`,
      }
    }
    return {
      text: leadDraft.isDuplicate
        ? `I parsed this enquiry, **but ${leadDraft.phone} already exists** in your leads:`
        : `I extracted **${leadDraft.detectedFields.join(', ')}** from your message. Review and click **Create lead**:`,
      leadDraft,
    }
  }

  // #4 Admin Insights Q&A
  const insightReply = handleAdminInsights(text, ctx)
  if (insightReply) return insightReply

  // #1 Live Lead Filtering & Search
  let filtered = [...ctx.leads]
  const criteria: string[] = []

  if (/\boverdue\b/.test(lower)) {
    filtered = filtered.filter((l) => isOpen(l) && isOverdue(l.followUpAt))
    criteria.push('overdue')
  } else if (/\bdue\s*today\b|\btoday\b/.test(lower)) {
    filtered = filtered.filter((l) => isOpen(l) && isDueToday(l.followUpAt))
    criteria.push('due today')
  }

  if (/\bstuck\b|\buntouched\b|\bstale\b|\bnot\s+contacted\b/.test(lower)) {
    const daysMatch = lower.match(/(\d+)\s*d(?:ays?)?/)
    const thresholdHours = daysMatch ? Number(daysMatch[1]) * 24 : 48
    filtered = filtered.filter((l) => isOpen(l) && hoursSince(l.updatedAt) >= thresholdHours)
    criteria.push(`untouched ${Math.round(thresholdHours / 24)}d+`)
  }

  const targetStatus = parseStatus(lower)
  if (targetStatus && /\b(show|list|find|which|stuck|leads?|enquir(?:y|ies)|in)\b/.test(lower)) {
    filtered = filtered.filter((l) => l.status === targetStatus)
    criteria.push(STATUS_LABELS[targetStatus])
  } else if (/\bopen\b/.test(lower)) {
    filtered = filtered.filter(isOpen)
    criteria.push('open')
  }

  if (/\bwhatsapp\b/.test(lower)) {
    filtered = filtered.filter((l) => l.source === 'whatsapp')
    criteria.push('from WhatsApp')
  } else if (/\bexcel\b|\bcsv\b|\bimport/.test(lower)) {
    filtered = filtered.filter((l) => l.source === 'excel')
    criteria.push('from Excel')
  } else if (/\bcall/.test(lower) && /\b(from|source|leads?)\b/.test(lower)) {
    filtered = filtered.filter((l) => l.source === 'call')
    criteria.push('from Call')
  }

  const minGuestsMatch = lower.match(/(\d{1,3})\s*\+?\s*(?:guests?|people|pax|adults?)/)
  if (minGuestsMatch) {
    const min = Number(minGuestsMatch[1])
    filtered = filtered.filter((l) => (l.people ?? 0) >= min)
    criteria.push(`${min}+ guests`)
  } else if (/\blarge\s+group\b|\bbig\s+group\b/.test(lower)) {
    filtered = filtered.filter((l) => (l.people ?? 0) >= 10)
    criteria.push('10+ guests')
  }

  if (/\bcorporate\b|\boffsite\b/.test(lower)) {
    filtered = filtered.filter((l) => l.purpose.toLowerCase().includes('corporate'))
    criteria.push('corporate')
  } else if (/\bfamily\b/.test(lower)) {
    filtered = filtered.filter((l) => l.purpose.toLowerCase().includes('family'))
    criteria.push('family')
  } else if (/\bwedding\b|\bevent\b/.test(lower)) {
    filtered = filtered.filter((l) => l.purpose.toLowerCase().includes('wedding'))
    criteria.push('wedding/event')
  } else if (/\bhoneymoon\b/.test(lower)) {
    filtered = filtered.filter((l) => l.purpose.toLowerCase().includes('honeymoon'))
    criteria.push('honeymoon')
  } else if (/\bpicnic\b/.test(lower)) {
    filtered = filtered.filter((l) => l.purpose.toLowerCase().includes('picnic'))
    criteria.push('day picnic')
  }

  if (/\bmy\s+leads\b|\bassigned\s+to\s+me\b|\bmine\b/.test(lower)) {
    filtered = filtered.filter((l) => l.assigneeId === ctx.currentUserId)
    criteria.push('assigned to you')
  }

  if (criteria.length > 0) {
    const shown = filtered.slice(0, 6)
    return {
      text:
        filtered.length === 0
          ? `No leads matched (${criteria.join(', ')}).`
          : `Found **${filtered.length}** lead${filtered.length === 1 ? '' : 's'} matching *${criteria.join(' · ')}*${filtered.length > 6 ? ' (showing top 6)' : ''}:`,
      leads: shown,
      suggestions:
        shown.length > 0
          ? [`Draft WhatsApp for ${shown[0].name.trim().split(/\s+/)[0] || shown[0].phone}`, 'Morning briefing']
          : getDefaultSuggestions(ctx),
    }
  }

  // Single lead lookup fallback
  const found = findLeadInText(text, ctx.leads)
  if (found) {
    const summary = visitSummary(found)
    return {
      text: `**${found.name.trim() || 'Unnamed enquiry'}** is currently **${STATUS_LABELS[found.status]}** (${SOURCE_LABELS[found.source]})${summary ? ` · ${summary}` : ''}.`,
      leads: [found],
      suggestions: [
        `Draft WhatsApp for ${found.name.trim().split(/\s+/)[0] || found.phone}`,
        `Add note on ${found.name.trim().split(/\s+/)[0] || found.phone}: followed up`,
        `Mark ${found.name.trim().split(/\s+/)[0] || found.phone} as quotation sent`,
      ],
    }
  }

  return {
    text: 'I didn’t catch a matching command. Try asking for a briefing, filtering leads, drafting a WhatsApp reply, or pasting a guest message with a phone number.',
    suggestions: getDefaultSuggestions(ctx),
  }
}
