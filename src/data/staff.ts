export interface StaffMember {
  id: string
  name: string
  initials: string
  role: string
}

export const STAFF: StaffMember[] = [
  { id: 'staff-sk', name: 'Sana Kapoor', initials: 'SK', role: 'Sales lead' },
  { id: 'staff-ar', name: 'Arjun Rao', initials: 'AR', role: 'Sales executive' },
  { id: 'staff-mp', name: 'Meera Patel', initials: 'MP', role: 'Front desk' },
]

export const STAFF_STORAGE_KEY = 'resortdesk.staff.v1'
