import type { Lead } from '../types'

function hoursFromNow(h: number): string {
  return new Date(Date.now() + h * 60 * 60 * 1000).toISOString()
}

function daysFromNow(d: number, hour = 10): string {
  const date = new Date()
  date.setDate(date.getDate() + d)
  date.setHours(hour, 0, 0, 0)
  return date.toISOString()
}

function daysAgo(d: number): string {
  return new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString()
}

export const SEED_LEADS: Lead[] = [
  {
    id: 'ld-001',
    phone: '9876543210',
    name: 'Ananya Mehta',
    notes: 'Family of 4 · prefers lake-view cottage · checking Dec 12–15',
    source: 'whatsapp',
    status: 'quotation',
    assigneeId: 'staff-sk',
    followUpAt: hoursFromNow(2),
    createdAt: daysAgo(3),
    updatedAt: daysAgo(1),
    history: [
      {
        id: 'n1',
        text: 'Sent cottage quote for 3 nights. Waiting on confirmation.',
        createdAt: daysAgo(1),
      },
    ],
  },
  {
    id: 'ld-002',
    phone: '9123456780',
    name: 'Rahul Krishnan',
    notes: 'Corporate offsite enquiry · 18 guests',
    source: 'call',
    status: 'contacted',
    assigneeId: 'staff-ar',
    followUpAt: hoursFromNow(-5),
    createdAt: daysAgo(5),
    updatedAt: daysAgo(2),
    history: [
      {
        id: 'n2',
        text: 'Spoke about banquet hall + rooms. Needs revised headcount.',
        createdAt: daysAgo(2),
      },
    ],
  },
  {
    id: 'ld-003',
    phone: '9988776655',
    name: 'Priya Shah',
    notes: 'Honeymoon package · spa add-on',
    source: 'excel',
    status: 'new',
    assigneeId: 'staff-mp',
    followUpAt: hoursFromNow(4),
    createdAt: daysAgo(1),
    updatedAt: daysAgo(1),
    history: [],
  },
  {
    id: 'ld-004',
    phone: '9012345678',
    name: 'Vikram Joshi',
    notes: 'Weekend stay · asked about pet policy',
    source: 'call',
    status: 'contacted',
    assigneeId: 'staff-sk',
    followUpAt: hoursFromNow(-28),
    createdAt: daysAgo(6),
    updatedAt: daysAgo(3),
    history: [
      {
        id: 'n3',
        text: 'Pets allowed in Garden Villa. Shared rate card.',
        createdAt: daysAgo(3),
      },
    ],
  },
  {
    id: 'ld-005',
    phone: '9765432109',
    name: 'Neha Kapoor',
    notes: 'Booked Lake Suite · check-in 5 Dec',
    source: 'whatsapp',
    status: 'booked',
    assigneeId: 'staff-sk',
    followUpAt: null,
    createdAt: daysAgo(8),
    updatedAt: daysAgo(2),
    history: [
      {
        id: 'n4',
        text: 'Advance paid. Confirmation WhatsApp sent.',
        createdAt: daysAgo(2),
      },
    ],
  },
  {
    id: 'ld-006',
    phone: '8899001122',
    name: 'Arjun Desai',
    notes: 'Budget mismatch after quote',
    source: 'excel',
    status: 'lost',
    assigneeId: 'staff-ar',
    followUpAt: null,
    createdAt: daysAgo(12),
    updatedAt: daysAgo(4),
    history: [
      {
        id: 'n5',
        text: 'Chose another property for price. Marked lost.',
        createdAt: daysAgo(4),
      },
    ],
  },
  {
    id: 'ld-007',
    phone: '9345678901',
    name: '',
    notes: '',
    source: 'call',
    status: 'new',
    assigneeId: 'staff-mp',
    followUpAt: hoursFromNow(1),
    createdAt: hoursFromNow(-2),
    updatedAt: hoursFromNow(-2),
    history: [],
  },
  {
    id: 'ld-008',
    phone: '9456123780',
    name: 'Sana Iqbal',
    notes: 'Group booking · 3 rooms · New Year eve',
    source: 'whatsapp',
    status: 'quotation',
    assigneeId: 'staff-ar',
    followUpAt: daysFromNow(1, 11),
    createdAt: daysAgo(2),
    updatedAt: daysAgo(1),
    history: [
      {
        id: 'n6',
        text: 'Shared NYE package PDF. Follow up tomorrow morning.',
        createdAt: daysAgo(1),
      },
    ],
  },
  {
    id: 'ld-009',
    phone: '9567812340',
    name: 'Karan Malhotra',
    notes: 'Day picnic enquiry',
    source: 'excel',
    status: 'new',
    assigneeId: 'staff-sk',
    followUpAt: daysFromNow(0, 16),
    createdAt: daysAgo(0),
    updatedAt: daysAgo(0),
    history: [],
  },
  {
    id: 'ld-010',
    phone: '9678901234',
    name: 'Meera Nair',
    notes: 'Anniversary dinner + overnight',
    source: 'call',
    status: 'contacted',
    assigneeId: 'staff-mp',
    followUpAt: daysFromNow(2, 15),
    createdAt: daysAgo(4),
    updatedAt: daysAgo(1),
    history: [
      {
        id: 'n7',
        text: 'Interested in candlelight setup. Sending menu options.',
        createdAt: daysAgo(1),
      },
    ],
  },
]
