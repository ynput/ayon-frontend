import type { EntityGroup, OperationResponseModel } from '@shared/api'
import type { FieldStats, GetTaskColumnStatsQueryVariables } from '@shared/api'
import type { OnSyncDataCallback } from '@shared/context'
import type { FolderNodeMap, TaskNodeMap, TasksByFolderMap } from './table'
import type { LoadingTasks, SoftErrorAction } from './index'
import type { ProjectDataContextProps } from '../context/project-data'
import { ExpandedState, OnChangeFn } from '@tanstack/react-table'
import type { ContextMenuItemConstructors } from '../hooks/useCellContextMenu'
import type { ProjectTableModulesType } from '@shared/hooks/useGroupByRemoteModules'
import type { QueryFilter } from './operations'
import { ReactNode } from 'react'
import { ProjectInfo } from '@shared/containers/DetailsPanel/helpers/mergeProjectInfo'

export interface ProjectOverviewProviderProps {
  children: ReactNode
  /** @deprecated unused, the overview data no longer waits for the GroupSettings remote */
  modules?: ProjectTableModulesType
  // keys the expanded rows in session storage; another table of the project needs its own
  page?: string
}

type QueryFilterParams = {
  filter: Record<string, unknown> | undefined
  filterString?: string
  search?: string
}

export interface ProjectOverviewContextType {
  isInitialized: boolean
  // Project Info
  projectInfo?: ProjectInfo
  projectName: string
  users: ProjectDataContextProps['users']
  // Attributes
  attribFields: ProjectDataContextProps['attribFields']

  // loading
  isLoading: boolean
  isLoadingMore: boolean
  isLoadingMoreGroups: boolean
  loadingTasks: LoadingTasks
  error?: string
  softError?: string // non-blocking error (e.g. for fetching tasks for expanded folders)
  softErrorAction?: SoftErrorAction
  // Data
  tasksMap: TaskNodeMap
  foldersMap: FolderNodeMap
  entitiesMap: FolderNodeMap & TaskNodeMap
  tasksByFolderMap: TasksByFolderMap
  fetchNextPage: (value?: string) => void
  onSyncData: OnSyncDataCallback
  folderStats?: FieldStats[]
  taskStats?: FieldStats[]
  folderStatsLoading: boolean
  taskStatsLoading: boolean
  folderStatsError?: unknown
  taskStatsError?: unknown
  // the task stats' arguments: the task columns' footer counts with them
  taskStatsArgs?: GetTaskColumnStatsQueryVariables

  // Grouping data
  taskGroups: EntityGroup[]

  // new folders and tasks: scrolled to, highlighted and shown whatever the filters
  onEntitiesCreated?: (ops: OperationResponseModel[], stayOpen: boolean) => void
  highlightedRows?: Map<string, number>
  scrollToRowId?: string | null
  rowsToSelect?: string[] // selected once scrolled to, which shows them in the details panel
  onScrolledToRow?: () => void

  // Query Filters - separate filters for tasks and folders
  taskFilters: QueryFilterParams
  folderFilters: QueryFilterParams
  // per-panel task stats args for slicer value counts — like the filters above but
  // with the panel's own filter excluded, so counts don't self-zero on selection
  getSlicerCountsArgs: (sliceType: string) => {
    projectName: string
    filter?: string
    folderFilter?: string
    search?: string
    folderIds?: string[]
    taskIds?: string[]
  }
  // folder ids selected in the slicer (selection roots, not expanded to subtree)
  selectedFolders: string[]
  // task ids selected via an entity-list slice
  selectedTaskIds: string[]
  // Backward compatibility for ProjectTableProvider (uses taskFilters)
  queryFilters: QueryFilterParams
  setQueryFilters: (queryFilters: QueryFilter) => void
  // nested filter stored next to the search bar's filter, already part of the filters above
  advancedFilter?: QueryFilter
  setAdvancedFilter?: (advancedFilter: QueryFilter | undefined, filter?: QueryFilter) => void

  // Dual filtering system
  combinedFilters: QueryFilter // For data fetching (includes slice filters)
  displayFilters: QueryFilter // For SearchFilterWrapper (excludes slice filters, except hierarchy)

  // Hierarchy
  showHierarchy: boolean
  updateShowHierarchy: (showHierarchy: boolean) => void

  // View mode grouping (top-level dropdown, independent from Customize panel groupBy)
  // undefined = view settings not loaded yet (dropdown shows empty)
  // null = hierarchy mode
  // string = groupBy field id (e.g. 'folderType', 'status', 'folder', 'none')
  viewGroupBy: string | null | undefined
  viewGroupByDesc: boolean // sort direction for grouping (true = descending)
  updateViewGroupBy: (viewGroupBy: string | null, desc?: boolean) => void

  // Flat folder view mode (viewGroupBy === 'folder')
  isFlatFolderView: boolean

  // Expanded state
  expanded: ExpandedState
  expandedIds: string[]
  toggleExpanded: (id: string) => void
  updateExpanded: OnChangeFn<ExpandedState>
  setExpanded: (expanded: ExpandedState) => void

  // links
  loadingLinksEntityIds: Set<string>
  onLinkColumnsVisibleChange?: (changes: Record<string, boolean>) => void
  /** @deprecated use onLinkColumnsVisibleChange */
  setLinksVisible?: (visible: boolean) => void

  // context menu items
  contextMenuItems: ContextMenuItemConstructors

  // move dialog
  movingEntities: import('@shared/containers/MoveEntityDialog').MultiEntityMoveData | null
  closeMoveDialog: () => void

  // entity ids currently rendered in the table's viewport - used to scope task
  // fetching (hierarchy mode) to folders actually on screen
  visibleEntityIds: string[]
  setVisibleEntityIds: (entityIds: string[]) => void

  // move dialog
}
