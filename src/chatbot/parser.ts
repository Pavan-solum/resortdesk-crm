import { addDays, format, isValid, nextDay, parse, type Day } from 'date-fns'
import type { LeadSource } from '../types'
import { normalizePhone } from '../utils/phone'
import type { LeadDraft } from './types'

const NAME_STOPWORDS = new Set([
  'hi',
  'hello',
  'hey',
  'dear',
  'sir',
  'madam',
  'thanks',
  'thank',
  'please',
  'call',
  'whatsapp',
  'text',
  'msg',
  'message',
  'need',
  'looking',
  'want',
  'interested',
  'room',
  'rooms',
  'resort',
  'villa',
  'cottage',
  'stay',
  'night',
  'nights',
  'day',
  'days',
  'adult',
  'adults',
  'guest',
  'guests',
  'people',
  'pax',
  'family',
  'trip',
  'wedding',
  'event',
  'corporate',
  'offsite',
  'honeymoon',
  'anniversary',
  'picnic',
  'budget',
  'quote',
  'quotation',
  'booking',
  'book',
])

const PURPOSE_KEYWORDS: Array<{ purpose: string; patterns: RegExp[] }> = [
  { purpose: 'Corporate / offsite', patterns: [/\b(corporate|offsite|team\s*outing|conference|company|seminar|workshop|retreat|office)\b/i] },
  { purpose: 'Wedding / event', patterns: [/\b(wedding|marriage|reception|sangeet|haldi|engagement|event|banquet|party|reunion|birthday)\b/i] },
  { purpose: 'Honeymoon', patterns: [/\b(honeymoon|couple\s*stay|romantic)\b/i] },
  { purpose: 'Anniversary', patterns: [/\b(anniversary)\b/i] },
  { purpose: 'Day picnic', patterns: [/\b(day\s*picnic|picnic|day\s*out|day\s*outing|day\s*pass|day\s*use)\b/i] },
  { purpose: 'Family trip', patterns: [/\b(family|kids|parents|relatives|get\s*together)\b/i] },
  { purpose: 'Leisure / holiday', patterns: [/\b(leisure|holiday|vacation|weekend|getaway|friends|chill|relax)\b/i] },
]

const WEEKDAY_MAP: Record<string, Day> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
}

export function extractPhone(raw: string): string {
  // Match Indian/international phone patterns with spaces, dashes, dots, parens
  const matches = raw.match(/(?:\+?\d[\d\s\-().]{8,16}\d)/g)
  if (!matches) return ''
  for (const m of matches) {
    const digits = m.replace(/\D/g, '')
    if (digits.length >= 10 && digits.length <= 13) {
      return normalizePhone(digits)
    }
  }
  return ''
}

export function extractVisitDate(raw: string, now = new Date()): string {
  const lower = raw.toLowerCase()

  if (/\bday\s+after\s+tomorrow\b/.test(lower)) {
    return format(addDays(now, 2), 'yyyy-MM-dd')
  }
  if (/\btomorrow\b/.test(lower)) {
    return format(addDays(now, 1), 'yyyy-MM-dd')
  }
  if (/\bthis\s+weekend\b/.test(lower)) {
    return format(nextDay(now, 6), 'yyyy-MM-dd')
  }
  if (/\bnext\s+weekend\b/.test(lower)) {
    return format(addDays(nextDay(now, 6), 7), 'yyyy-MM-dd')
  }
  const weekdayMatch = lower.match(/\b(?:next\s+|on\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues?|wed|thurs?|fri|sat)\b/)
  if (weekdayMatch) {
    const dayIdx = WEEKDAY_MAP[weekdayMatch[1]]
    if (dayIdx !== undefined) {
      return format(nextDay(now, dayIdx), 'yyyy-MM-dd')
    }
  }

  // ISO yyyy-MM-dd
  const iso = raw.match(/\b(20\d{2}-\d{1,2}-\d{1,2})\b/)
  if (iso) {
    const d = parse(iso[1], 'yyyy-M-d', now)
    if (isValid(d)) return format(d, 'yyyy-MM-dd')
  }

  // dd/MM/yyyy or dd-MM-yyyy
  const dmy = raw.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2}|\d{2})\b/)
  if (dmy) {
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3]
    const d = parse(`${dmy[1]}/${dmy[2]}/${year}`, 'd/M/yyyy', now)
    if (isValid(d)) return format(d, 'yyyy-MM-dd')
  }

  // "15 Jan", "15th January 2027", "Jan 15"
  const monthNames = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
  const dm = raw.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthNames})(?:\\s+(20\\d{2}))?\\b`, 'i'))
  if (dm) {
    const year = dm[3] ? Number(dm[3]) : now.getFullYear()
    const d = parse(`${dm[1]} ${dm[2].slice(0, 3)} ${year}`, 'd MMM yyyy', now)
    if (isValid(d)) {
      if (!dm[3] && d < addDays(now, -1)) {
        const nextYr = parse(`${dm[1]} ${dm[2].slice(0, 3)} ${year + 1}`, 'd MMM yyyy', now)
        if (isValid(nextYr)) return format(nextYr, 'yyyy-MM-dd')
      }
      return format(d, 'yyyy-MM-dd')
    }
  }

  const md = raw.match(new RegExp(`\\b(${monthNames})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d{2}))?\\b`, 'i'))
  if (md) {
    const year = md[3] ? Number(md[3]) : now.getFullYear()
    const d = parse(`${md[2]} ${md[1].slice(0, 3)} ${year}`, 'd MMM yyyy', now)
    if (isValid(d)) {
      if (!md[3] && d < addDays(now, -1)) {
        const nextYr = parse(`${md[2]} ${md[1].slice(0, 3)} ${year + 1}`, 'd MMM yyyy', now)
        if (isValid(nextYr)) return format(nextYr, 'yyyy-MM-dd')
      }
      return format(d, 'yyyy-MM-dd')
    }
  }

  return ''
}

function extractDays(raw: string): number | null {
  // e.g. "3d/2n" or "2n/3d"
  const dn = raw.match(/\b(\d{1,2})\s*d\s*[/-]\s*(\d{1,2})\s*n\b/i)
  if (dn) return Number(dn[1])
  const nd = raw.match(/\b(\d{1,2})\s*n\s*[/-]\s*(\d{1,2})\s*d\b/i)
  if (nd) return Number(nd[2])

  const dayMatch = raw.match(/\b(\d{1,2})\s*(?:days?|d)\b/i)
  if (dayMatch) {
    const n = Number(dayMatch[1])
    if (n >= 1 && n <= 30) return n
  }
  const nightMatch = raw.match(/\b(\d{1,2})\s*(?:nights?|n)\b/i)
  if (nightMatch) {
    const n = Number(nightMatch[1])
    if (n >= 1 && n <= 30) return n + 1
  }
  if (/\bweekend\b/i.test(raw)) return 2
  return null
}

function extractPeople(raw: string): number | null {
  // Avoid counting phone digits
  const cleaned = raw.replace(/(?:\+?\d[\d\s\-().]{8,16}\d)/g, ' ')
  const patterns = [
    /\b(?:for|total|around|approx\.?)\s*(\d{1,3})\s*(?:people|persons?|guests?|adults?|pax|members?)\b/i,
    /\b(\d{1,3})\s*(?:people|persons?|guests?|adults?|pax|members?)\b/i,
    /\b(?:family|group|team)\s+of\s+(\d{1,3})\b/i,
  ]
  for (const re of patterns) {
    const m = cleaned.match(re)
    if (m) {
      const n = Number(m[1])
      if (n >= 1 && n <= 500) return n
    }
  }
  return null
}

function extractPurpose(raw: string): string {
  for (const entry of PURPOSE_KEYWORDS) {
    if (entry.patterns.some((re) => re.test(raw))) return entry.purpose
  }
  return ''
}

function cleanNameCandidate(candidate: string): string {
  const words = candidate
    .trim()
    .replace(/^[-–—:,\s]+|[-–—:,\s.]+$/g, '')
    .split(/\s+/)
    .filter((w) => /^[A-Za-z][A-Za-z'.]*$/.test(w) && !NAME_STOPWORDS.has(w.toLowerCase()))
  if (words.length === 0 || words.length > 3) return ''
  return words
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
}

function extractName(raw: string): string {
  const explicitPatterns = [
    /\bname\s*[:=-]\s*([A-Za-z][A-Za-z\s'.]{1,36}?)(?:[,;\n]|$|\bphone\b|\bcall\b|\bfor\b|\d)/i,
    /\b(?:this\s+is|i\s+am|i'm|myself|from)\s+([A-Za-z][A-Za-z\s'.]{1,28}?)(?:[,;\n.]|$|\s+(?:here|calling|looking|need|want|for|on|\d))/i,
    /[-–—]\s*([A-Za-z][A-Za-z'.]*(?:\s+[A-Za-z][A-Za-z'.]*)?)\s*$/,
    /\badd\s+(?:lead|enquiry)\s+(?:for\s+)?([A-Za-z][A-Za-z'.]*(?:\s+[A-Za-z][A-Za-z'.]*)?)\s*[,:-]?\s*(?:\+?\d)/i,
  ]
  for (const re of explicitPatterns) {
    const m = raw.match(re)
    if (m?.[1]) {
      const cleaned = cleanNameCandidate(m[1])
      if (cleaned) return cleaned
    }
  }
  return ''
}

function inferSource(raw: string): LeadSource {
  if (/\b(call|called|phone|ring|missed\s*call|inbound)\b/i.test(raw)) return 'call'
  return 'whatsapp'
}

export function parseLeadFromText(raw: string, existingPhones: Set<string>): LeadDraft | null {
  const phone = extractPhone(raw)
  if (!phone) return null

  const name = extractName(raw)
  const visitDate = extractVisitDate(raw)
  const days = extractDays(raw)
  const people = extractPeople(raw)
  const purpose = extractPurpose(raw)
  const source = inferSource(raw)
  const isDuplicate = existingPhones.has(phone)

  const detectedFields: string[] = ['Phone']
  if (name) detectedFields.push('Name')
  if (visitDate) detectedFields.push('Visit date')
  if (days) detectedFields.push('Days')
  if (people) detectedFields.push('Guests')
  if (purpose) detectedFields.push('Purpose')

  // Strip command prefixes like "add lead" so stored notes stay clean
  const notes = raw
    .trim()
    .replace(/^(?:please\s+)?(?:add|create|save|new)\s+(?:a\s+)?(?:lead|enquiry)\s*[:,-]?\s*/i, '')
    .slice(0, 280)

  return {
    phone,
    name,
    notes,
    visitDate,
    purpose,
    days,
    people,
    source,
    isDuplicate,
    detectedFields,
  }
}
