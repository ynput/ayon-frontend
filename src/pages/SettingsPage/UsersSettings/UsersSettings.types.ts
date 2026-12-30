import type { ColumnItemModel, UserListItem } from '@shared/api'
import type { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'

export type SettingsUser = UserListItem

/** What a view of the users page stores, in the format of the other pages' views */
export type UsersViewSettings = {
  filter?: QueryFilter
  columns?: ColumnItemModel[]
  sortBy?: string[]
}
