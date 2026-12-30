import type { AttributeModel } from '@shared/api'
import type { AddColumnItem } from '@shared/components/ProjectTableSettings/addColumnsMenu'
import type { SettingsPanelItem } from '@shared/components/SettingsPanel'
import type { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
import { getAttributeIcon, hasEnumOptions } from '@shared/util'

export const USERS_VIEW_TYPE = 'users'

/**
 * The columns of the users table in their default order.
 * The server sorts by the same ids (`sortBy` of the users query).
 */
export const USER_COLUMNS = [
  { value: 'active', label: 'Active' },
  { value: 'name', label: 'Username' },
  { value: 'fullName', label: 'Full name' },
  { value: 'accessLevel', label: 'Access level' },
  // only with licenses
  { value: 'userPool', label: 'License' },
  { value: 'email', label: 'Email' },
  { value: 'invitation', label: 'Invitation' },
  { value: 'defaultAccessGroups', label: 'Default projects access' },
  { value: 'hasPassword', label: 'Has password' },
] as const satisfies readonly SettingsPanelItem[]

/** The values of the access level and invitation, as the server names them */
export const ACCESS_LEVELS = [
  { id: 'admin', label: 'Admin' },
  { id: 'manager', label: 'Manager' },
  { id: 'user', label: 'User' },
  { id: 'service', label: 'Service' },
]

export const INVITATIONS = [
  { id: 'none', label: 'Not invited' },
  { id: 'pending', label: 'Pending' },
  { id: 'accepted', label: 'Accepted' },
  { id: 'expired', label: 'Expired' },
]

export type UserColumnId = (typeof USER_COLUMNS)[number]['value']

export const USER_COLUMN_IDS: string[] = USER_COLUMNS.map(({ value }) => value)

// The columns of the attributes, hidden until someone shows them. Column ids are part of css
// variables, which can't have the dot of the server's keys.
const ATTRIBUTE_COLUMN = 'attrib_'
const ATTRIBUTE_KEY = 'attrib.'

export const getAttributeColumnId = (name: string) => `${ATTRIBUTE_COLUMN}${name}`

export const isAttributeColumn = (id: string) => id.startsWith(ATTRIBUTE_COLUMN)

/** Whether the table shows the column until someone changes that */
export const isShownByDefault = (id: string) =>
  !isAttributeColumn(id) && !['defaultAccessGroups', 'hasPassword'].includes(id)

export const getAttributeColumns = (attributes: AttributeModel[]): AddColumnItem[] =>
  attributes.map(({ name, data, scope, builtin }) => ({
    value: getAttributeColumnId(name),
    label: data.title || name,
    icon: getAttributeIcon(name, data.type, hasEnumOptions(data)),
    // groups them in the Add column menu
    attrib: { builtin, scope },
  }))

/** Whether the table can show the values as they are */
export const isTextAttribute = ({ data }: AttributeModel) =>
  !data.enum?.length && data.type !== 'boolean' && data.type !== 'datetime'

/** Column ids as the keys of the server's `sortBy`, with their `-` for descending */
export const toServerSort = (sortBy?: string[]) =>
  sortBy?.map((key) => key.replace(/^(-?)attrib_/, `$1${ATTRIBUTE_KEY}`))

/**
 * A saved view can have a filter by an attribute that is gone. The server would refuse it, and the
 * filter bar can't show it.
 */
export const withoutUnknownAttributes = (
  filter: QueryFilter,
  attributes: AttributeModel[],
): QueryFilter => {
  const known = ['fullName', 'email', ...attributes.map(({ name }) => name)]
  return {
    ...filter,
    conditions: filter.conditions
      ?.filter(
        (condition) =>
          !('key' in condition) ||
          !condition.key.startsWith(ATTRIBUTE_KEY) ||
          known.includes(condition.key.slice(ATTRIBUTE_KEY.length)),
      )
      .map((condition) =>
        'key' in condition ? condition : withoutUnknownAttributes(condition, attributes),
      ),
  }
}

export const getUserColumnLabel = (id: UserColumnId) =>
  USER_COLUMNS.find(({ value }) => value === id)?.label ?? id
