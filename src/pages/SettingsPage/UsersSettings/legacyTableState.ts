import type { RecordsTableState } from '@shared/containers'
import { readLocalStorage } from '@shared/hooks/useLocalStorage'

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
