import { UserPoolModel } from '@shared/api'
import type { RecordsTableState } from '@shared/containers'
import { readLocalStorage } from '@shared/hooks/useLocalStorage'
import { getInvitationState } from './InvitationStatusHelpers'
import type { InvitationFields } from './InvitationStatus'

type SortableUser = InvitationFields & {
  name?: string
  attrib?: { fullName?: string | null; email?: string | null }
  userPool?: string | null
  isAdmin?: boolean
  isManager?: boolean
  isService?: boolean
  active?: boolean
  hasPassword?: boolean
  accessGroupList?: string[]
  defaultAccessGroups?: string[]
}

// empty values first, and numbers in names by value (user2 before user10)
const compareText = (a?: string | null, b?: string | null) =>
  (a || '').localeCompare(b || '', undefined, { numeric: true })

// licenses by label, then the ones that no longer exist, then users without one
const comparePools = (a: SortableUser, b: SortableUser, userPools: UserPoolModel[]) => {
  const getLabel = ({ userPool }: SortableUser) => userPools.find((p) => p.id === userPool)?.label
  const getRank = (user: SortableUser) => (getLabel(user) ? 0 : user.userPool ? 1 : 2)
  return getRank(a) - getRank(b) || compareText(getLabel(a), getLabel(b))
}

const getAccessLevelRank = (user: SortableUser) => {
  if (user.isService) return 4
  if (user.isAdmin) return 0
  if (user.isManager) return 1
  const hasNoGroup = user.accessGroupList?.length === 1 && user.accessGroupList[0] === 'none'
  return hasNoGroup ? 3 : 2
}

const INVITE_SORT_RANK = { none: 0, expired: 1, pending: 2, accepted: 3 }

/** How each column of the users table sorts, by column id */
export const getUserComparators = (
  userPools: UserPoolModel[],
): Record<string, (a: SortableUser, b: SortableUser) => number> => ({
  name: (a, b) => compareText(a.name, b.name),
  fullName: (a, b) => compareText(a.attrib?.fullName, b.attrib?.fullName),
  email: (a, b) => compareText(a.attrib?.email, b.attrib?.email),
  userPool: (a, b) => comparePools(a, b, userPools),
  // inactive users after the active ones of their level
  accessLevel: (a, b) =>
    getAccessLevelRank(a) - getAccessLevelRank(b) || Number(!!b.active) - Number(!!a.active),
  defaultAccessGroups: (a, b) =>
    compareText(a.defaultAccessGroups?.join(', '), b.defaultAccessGroups?.join(', ')),
  hasPassword: (a, b) => Number(!!a.hasPassword) - Number(!!b.hasPassword),
  active: (a, b) => Number(!!a.active) - Number(!!b.active),
  invitation: (a, b) =>
    INVITE_SORT_RANK[getInvitationState(a)] - INVITE_SORT_RANK[getInvitationState(b)],
})

// the users table's column widths, order and sort (stateKey), saved by the table on every change
export const USERS_TABLE_STATE_KEY = 'users-table'

// Before AYON's own table this was a primereact DataTable, which saved its state under another key,
// with the fields of its columns
const OLD_TABLE_STATE_KEY = 'users-datatable'
const OLD_COLUMN_FIELDS: Record<string, string> = {
  name: 'name',
  'attrib.fullName': 'fullName',
  'attrib.email': 'email',
  userPool: 'userPool',
  accessLevel: 'accessLevel',
  defaultAccessGroups: 'defaultAccessGroups',
  hasPassword: 'hasPassword',
  active: 'active',
  inviteSentAt: 'invitation',
}

export type OldUsersTableState = {
  sortField?: string
  sortOrder?: 1 | -1 | 0 | null
  columnOrder?: string[] | null
  // px of each column in the order they were shown, `200,180,...`
  columnWidths?: string
}

/** The state that the DataTable saved, as the table saves it now */
export const fromOldUsersTableState = (old: OldUsersTableState): RecordsTableState => {
  const { sortField, sortOrder, columnOrder, columnWidths } = old
  const toId = (field: string) => OLD_COLUMN_FIELDS[field]
  const state: RecordsTableState = {}

  const sortId = sortField && toId(sortField)
  if (sortId && sortOrder) state.sorting = [{ id: sortId, desc: sortOrder === -1 }]

  const order = columnOrder?.map(toId).filter(Boolean)
  if (order?.length) state.order = order

  const widths = columnWidths?.split(',').map(Number) ?? []
  const ids = Object.values(OLD_COLUMN_FIELDS)
  // without licenses there was no License column
  const shown = [order ?? [], ids, ids.filter((id) => id !== 'userPool')].find(
    ({ length }) => length === widths.length,
  )
  if (shown?.length && widths.every((width) => width > 0)) {
    state.sizing = Object.fromEntries(shown.map((id, i) => [id, widths[i]]))
  }
  return state
}

/** Takes over the widths, order and sort from before the update, once */
export const migrateUsersTableState = () => {
  const old = readLocalStorage<OldUsersTableState | null>(OLD_TABLE_STATE_KEY, null)
  if (!old) return
  try {
    if (!localStorage.getItem(USERS_TABLE_STATE_KEY)) {
      localStorage.setItem(USERS_TABLE_STATE_KEY, JSON.stringify(fromOldUsersTableState(old)))
    }
    localStorage.removeItem(OLD_TABLE_STATE_KEY)
  } catch {
    // storage full or blocked: the table starts with its defaults
  }
}

export const getUsersTableState = () =>
  readLocalStorage<RecordsTableState>(USERS_TABLE_STATE_KEY, {})

/** The users in the table's order: its saved sort, or as they are without one */
export const sortUsers = <T extends object>(users: T[], userPools: UserPoolModel[]): T[] => {
  const { sorting = [] } = getUsersTableState()
  if (!sorting.length) return users
  const comparators = getUserComparators(userPools)
  return [...users].sort((a, b) => {
    for (const { id, desc } of sorting) {
      const result = comparators[id]?.(a, b)
      if (result) return desc ? -result : result
    }
    return 0
  })
}
