import type { Lead, ViewId } from '../types'
import type { Permission, SafeUser, UserRole } from './types'

export const ROLE_ORDER: UserRole[] = ['admin', 'manager', 'agent']

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  manager: 'Manager',
  agent: 'Agent',
}

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin: 'Full access to leads, imports, insights, user creation, roles, and demo reset.',
  manager: 'Views and manages all leads, imports Excel/CSV, views insights, and views the team.',
  agent: 'Creates enquiries and manages only their own assigned leads and follow-ups.',
}

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  admin: [
    'leads:view_all',
    'leads:create',
    'leads:edit_any',
    'leads:edit_own',
    'leads:assign',
    'leads:delete',
    'leads:import',
    'insights:view',
    'users:view',
    'users:create',
    'users:manage',
    'system:reset_demo',
  ],
  manager: [
    'leads:view_all',
    'leads:create',
    'leads:edit_any',
    'leads:edit_own',
    'leads:assign',
    'leads:delete',
    'leads:import',
    'insights:view',
    'users:view',
  ],
  agent: [
    'leads:create',
    'leads:edit_own',
  ],
}

export const PERMISSION_LABELS: Record<Permission, string> = {
  'leads:view_all': 'View all team leads',
  'leads:create': 'Add new enquiries',
  'leads:edit_any': 'Edit any lead',
  'leads:edit_own': 'Edit assigned leads',
  'leads:assign': 'Assign / reassign leads',
  'leads:delete': 'Delete leads',
  'leads:import': 'Bulk Excel / CSV import',
  'insights:view': 'View sales insights',
  'users:view': 'View team directory',
  'users:create': 'Create user accounts',
  'users:manage': 'Manage roles & status',
  'system:reset_demo': 'Reset demo data',
}

export function hasPermission(user: Pick<SafeUser, 'role' | 'active'> | null, permission: Permission): boolean {
  if (!user || !user.active) return false
  return ROLE_PERMISSIONS[user.role].includes(permission)
}

export function canViewLead(
  user: Pick<SafeUser, 'id' | 'role' | 'active'> | null,
  lead: Pick<Lead, 'assigneeId'>,
): boolean {
  if (!user || !user.active) return false
  if (hasPermission(user, 'leads:view_all')) return true
  return lead.assigneeId === user.id
}

export function canEditLead(
  user: Pick<SafeUser, 'id' | 'role' | 'active'> | null,
  lead: Pick<Lead, 'assigneeId'>,
): boolean {
  if (!user || !user.active) return false
  if (hasPermission(user, 'leads:edit_any')) return true
  return hasPermission(user, 'leads:edit_own') && lead.assigneeId === user.id
}

export function canAccessView(
  user: Pick<SafeUser, 'role' | 'active'> | null,
  view: ViewId,
): boolean {
  if (!user || !user.active) return false
  switch (view) {
    case 'today':
    case 'leads':
    case 'pipeline':
      return true
    case 'import':
      return hasPermission(user, 'leads:import')
    case 'insights':
      return hasPermission(user, 'insights:view')
    case 'team':
      return hasPermission(user, 'users:view')
    default:
      return false
  }
}
