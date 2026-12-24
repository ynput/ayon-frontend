import type { SettingsPanelItem } from '@shared/components/SettingsPanel'

export const USERS_VIEW_TYPE = 'users'

/**
 * The columns of the users table in their default order.
 * The server sorts by the same ids (`sortBy` of the users query).
 */
export const USER_COLUMNS = [
  { value: 'name', label: 'Username' },
  { value: 'fullName', label: 'Full name' },
  { value: 'email', label: 'Email' },
  // only with licenses
  { value: 'userPool', label: 'License' },
  { value: 'accessLevel', label: 'Access level' },
  { value: 'defaultAccessGroups', label: 'Default projects access' },
  { value: 'hasPassword', label: 'Has password' },
  { value: 'active', label: 'Active' },
  { value: 'invitation', label: 'Invitation' },
] as const satisfies readonly SettingsPanelItem[]

export type UserColumnId = (typeof USER_COLUMNS)[number]['value']

export const USER_COLUMN_IDS: string[] = USER_COLUMNS.map(({ value }) => value)

export const getUserColumnLabel = (id: UserColumnId) =>
  USER_COLUMNS.find(({ value }) => value === id)?.label ?? id
