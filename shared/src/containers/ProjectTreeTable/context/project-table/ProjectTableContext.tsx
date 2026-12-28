/**
 * Project Table Context
 *
 * This context serves as the central data management layer for the project table component.
 * It performs three main functions:
 *
 * 1. **Props Forwarding**: Acts as a bridge to forward essential props (project info, users,
 *    attributes, filters, etc.) down to child components throughout the table hierarchy.
 *
 * 2. **Table Data Structure Building**: Transforms raw project data into structured table rows
 *    that can be consumed by the table component. This includes processing folders, tasks,
 *    and entities into a unified table format.
 *
 * 3. **Multi-Modal Data Presentation**: Supports three different data presentation modes:
 *    - **Hierarchy Mode**: Builds nested folder/task relationships with expandable rows
 *    - **Tasks List Mode**: Flattened view of tasks without hierarchical structure
 *    - **Groups Mode**: Groups entities by specified criteria (entity type, custom groups)
 *
 * The context also provides utility functions for entity relationships, expansion state
 * management, filtering,  and folder inheritance operations.
 */
import { ReactNode, useCallback, useId, useMemo } from 'react'
import { useParams, useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { ExpandedState, OnChangeFn } from '@tanstack/react-table'
import useBuildProjectDataTable from '../../hooks/useBuildProjectDataTable'
import {
  EntitiesMap,
  EntityMap,
  FolderNodeMap,
  TableRow,
  TaskNodeMap,
  TasksByFolderMap,
} from '../../types/table'
import useFolderRelationships, {
  FindInheritedValueFromAncestors,
  FindNonInheritedValues,
  GetAncestorsOf,
  GetInheritedDependents,
} from '../../hooks/useFolderRelationships'
import { ProjectTableAttribute, LoadingTasks, SoftErrorAction } from '../../types'
import type { QueryFilter } from '../../types/folders'
import { ContextMenuItemConstructors } from '../../hooks/useCellContextMenu'
import type { EntityGroup } from '@shared/api'
import type { GroupCountsMap } from '@shared/api'
import useBuildGroupByTableData, { GroupByEntityType } from '../../hooks/useBuildGroupByTableData'
import {
  useProjectContext,
  type PowerpackContextType,
  type OnSyncDataCallback,
} from '@shared/context'
import { TableGroupBy, useColumnSettingsContext } from '../column-settings/ColumnSettingsContext'
import type { ProjectTableModulesType } from '@shared/hooks/useGroupByRemoteModules'
import type { SubtasksManagerProps } from '@shared/components/SubtasksManager/SubtasksManagerWrapper'
import { RowId } from '../../utils'
import { ProjectTableContext } from './ProjectTableContextInstance'
import { parseRowId } from './ProjectTableContextHelpers'
import { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit'

export type ToggleExpandAll = (rowIds: RowId[], expand?: boolean) => void
export type ToggleExpands = (rowIds: RowId[], expand?: boolean) => void

export interface ProjectTableContextType {
  isInitialized: ProjectTableProviderProps['isInitialized']
  isLoading: ProjectTableProviderProps['isLoading']
  users: ProjectTableProviderProps['users']
  // Attributes
  attribFields: ProjectTableProviderProps['attribFields']
  attribFieldsScoped: ProjectTableProviderProps['attribFields']
  error?: string
  softError?: string // shows a warning banner but doesn't block the table from rendering
  softErrorAction?: SoftErrorAction

  scopes: ProjectTableProviderProps['scopes']

  // Data
  tableData: TableRow[]
  tasksMap: ProjectTableProviderProps['tasksMap']
  foldersMap: ProjectTableProviderProps['foldersMap']
  entitiesMap: ProjectTableProviderProps['entitiesMap']
  fetchNextPage: ProjectTableProviderProps['fetchNextPage']
  onSyncData: ProjectTableProviderProps['onSyncData']
  getEntityById: (id: string, field?: string) => EntityMap | undefined // if the entity is not found, we explicity search for the field
  isRowReadOnly: (rowId: string) => boolean // TableRow.readOnly or the table's readOnly: no cell of the row can be edited
  getRowById: (rowId: string) => TableRow | undefined // any row of tableData, sub rows included
  readOnly?: boolean // the whole table: nothing can be edited
  tableId: string // marks the table's container, so its key handlers skip other tables' keys
  loadingLinksEntityIds?: Set<string>
  isLoadingMoreGroups: boolean

  // grouping
  groups: ProjectTableProviderProps['groups']
  overrideGroupBy?: ProjectTableProviderProps['overrideGroupBy']

  // Filters
  queryFilters: ProjectTableProviderProps['queryFilters']

  // Hierarchy
  showHierarchy: ProjectTableProviderProps['showHierarchy']
  updateShowHierarchy: ProjectTableProviderProps['updateShowHierarchy']
  hierarchyOptions?: ProjectTableProviderProps['hierarchyOptions']
  hierarchyActive?: ProjectTableProviderProps['hierarchyActive']

  // Flat folder view
  isFlatFolderView?: boolean

  // Expanded state
  expanded: ProjectTableProviderProps['expanded']
  setExpanded: ProjectTableProviderProps['setExpanded']
  toggleExpanded: ProjectTableProviderProps['toggleExpanded']
  updateExpanded: ProjectTableProviderProps['updateExpanded']
  toggleExpandAll: ToggleExpandAll
  toggleExpands: ToggleExpands // expand/collapse multiple rows at once

  // Folder Relationships
  getInheritedDependents: GetInheritedDependents
  findInheritedValueFromAncestors: FindInheritedValueFromAncestors
  findNonInheritedValues: FindNonInheritedValues
  getAncestorsOf: GetAncestorsOf

  // Context menu
  contextMenuItems: ProjectTableProviderProps['contextMenuItems']

  // Powerpack context
  powerpack?: ProjectTableProviderProps['powerpack']

  // remote modules
  modules: ProjectTableProviderProps['modules']

  // SubtasksManager
  SubtasksManager?: React.ComponentType<SubtasksManagerProps>

  // player
  playerOpen?: ProjectTableProviderProps['playerOpen']
  onOpenPlayer?: ProjectTableProviderProps['onOpenPlayer']

  // Views
  onResetView?: () => void

  // lists not shown in the list columns, e.g. the list being viewed
  hiddenListIds?: string[]

  // double-clicking a folder in the Folder column: the page opens it (e.g. on another page)
  onOpenFolder?: ProjectTableProviderProps['onOpenFolder']

  // router hooks
  useParams?: typeof useParams
  useNavigate?: typeof useNavigate
  useLocation?: typeof useLocation
  useSearchParams?: typeof useSearchParams

  // redux
  dispatch?: ThunkDispatch<any, any, UnknownAction>
}

export type TableUser = {
  name: string
  fullName?: string | null
  hidden?: boolean
}

export interface ProjectTableProviderProps {
  children: ReactNode
  isInitialized: boolean

  // loading
  isLoading: boolean
  isLoadingMore: boolean
  isLoadingMoreGroups?: boolean // a group's next page is loading
  loadingTasks?: LoadingTasks
  error?: string
  softError?: string // shows a warning banner but doesn't block the table from rendering
  softErrorAction?: SoftErrorAction
  users: TableUser[]
  // Attributes
  attribFields: ProjectTableAttribute[]
  scopes: string[]

  // Flat folder view
  isFlatFolderView?: boolean

  // data
  tasksMap: TaskNodeMap
  foldersMap: FolderNodeMap
  entitiesMap: EntitiesMap
  tasksByFolderMap: TasksByFolderMap
  tableRows?: TableRow[] // any extra rows that we want to add to the table
  selectedFolders?: string[]

  // grouping
  groups: EntityGroup[]
  groupRowFunc?: (node: any) => TableRow
  overrideGroupBy?: TableGroupBy
  // filter-aware per-group counts for the active grouping (overlaid onto group rows)
  groupCounts?: GroupCountsMap
  groupCountsComplete?: boolean

  // links loading
  loadingLinksEntityIds?: Set<string>

  // data functions
  fetchNextPage: (value?: string) => void
  onSyncData: OnSyncDataCallback

  // Filters
  queryFilters: {
    filter: QueryFilter | undefined
    filterString?: string
    search: string | undefined
  }

  // Hierarchy
  showHierarchy: boolean
  updateShowHierarchy: (showHierarchy: boolean) => void

  // Expanded state
  expanded: ExpandedState
  toggleExpanded: (id: string) => void
  updateExpanded: OnChangeFn<ExpandedState>
  setExpanded: React.Dispatch<React.SetStateAction<ExpandedState>>

  // context menu
  contextMenuItems: ContextMenuItemConstructors

  // powerpack context
  powerpack?: PowerpackContextType

  // remote modules
  modules: ProjectTableModulesType

  groupByConfig?: {
    entityType?: GroupByEntityType
    // drops empty groups whatever the user setting, when a filter already decides the groups
    hideEmpty?: boolean
  }

  // Custom hierarchy-like options for the group-by settings panel
  // Overrides the default Hierarchy/Folder options when provided
  hierarchyOptions?: Array<{ value: string; label: string; icon: string }>

  // Whether hierarchy mode is active (for panel display only)
  // Used when showHierarchy must stay false for table internals (e.g. infinite scroll)
  // but the panel should still highlight the hierarchy option
  hierarchyActive?: boolean

  // SubtasksManager component
  SubtasksManager?: React.ComponentType<SubtasksManagerProps>

  // player
  playerOpen?: boolean
  onOpenPlayer?: (
    targetIds: {
      taskId?: string
      folderId?: string
      productId?: string
      versionId?: string
    },
    config?: { quickView?: boolean; goToPosition?: number; reviewableId?: string },
  ) => void
  // views
  onResetView?: () => void
  hiddenListIds?: string[]
  // without it, double-clicking a folder in the Folder column opens its details
  onOpenFolder?: (folderId: string, event: React.MouseEvent) => void
  // no row can be edited
  readOnly?: boolean
  // router hooks
  useParams?: typeof useParams
  useNavigate?: typeof useNavigate
  useLocation?: typeof useLocation
  useSearchParams?: typeof useSearchParams
  // redux
  dispatch?: ThunkDispatch<any, any, UnknownAction>
}

export const ProjectTableProvider = ({
  children,
  foldersMap,
  tableRows,
  tasksMap,
  entitiesMap,
  tasksByFolderMap,
  selectedFolders,
  expanded,
  showHierarchy,
  loadingTasks,
  isLoadingMore,
  isLoadingMoreGroups = false,
  isLoading,
  error,
  softError,
  softErrorAction,
  isInitialized,
  users,
  attribFields,
  scopes,
  groups,
  groupRowFunc,
  overrideGroupBy,
  groupCounts,
  groupCountsComplete,
  queryFilters,
  updateShowHierarchy,
  toggleExpanded,
  updateExpanded,
  fetchNextPage,
  onSyncData,
  setExpanded,
  contextMenuItems,
  powerpack,
  modules,
  loadingLinksEntityIds,
  groupByConfig,
  hierarchyOptions,
  hierarchyActive,
  isFlatFolderView,
  SubtasksManager,
  // player
  playerOpen,
  onOpenPlayer,
  // views
  onResetView,
  hiddenListIds,
  onOpenFolder,
  readOnly,
  useParams,
  useNavigate,
  useLocation,
  useSearchParams,
  // redux
  dispatch,
}: ProjectTableProviderProps) => {
  const { attrib: projectAttrib } = useProjectContext()
  const {
    groupBy: columnSettingsGroupBy,
    groupByConfig: { showEmpty: showEmptyGroups = true } = {},
  } = useColumnSettingsContext()

  // DATA TO TABLE
  const defaultTableData = useBuildProjectDataTable({
    foldersMap,
    tasksMap,
    rows: tableRows,
    tasksByFolderMap,
    expanded,
    showHierarchy,
    isFlatFolderView,
    showEmptyFolders: showEmptyGroups,
    loadingTasks,
    isLoadingMore,
    selectedFolders,
  })

  // overrideGroupBy (from view dropdown) takes priority over Customize panel's groupBy.
  // In flat folder view, ignore both — the 'folder' sentinel persisted on the server
  // must not leak into grouping logic (it's only used to distinguish the mode from 'none').
  const effectiveGroupBy = isFlatFolderView ? undefined : overrideGroupBy || columnSettingsGroupBy

  const buildGroupByTableData = useBuildGroupByTableData({
    entities: entitiesMap,
    entityType: groupByConfig?.entityType || 'unknown',
    groups: groups,
    attribFields,
    showEmpty: showEmptyGroups && !groupByConfig?.hideEmpty,
    groupRowFunc,
    groupCounts,
    groupCountsComplete,
  })

  const attribFieldsScoped = useMemo(
    () => attribFields.filter((attrib) => attrib.scope?.some((scope) => scopes.includes(scope))),
    [attribFields, scopes],
  )

  // if we are grouping by something, we ignore current tableData and format the data based on the groupBy
  const groupedTableData = useMemo(
    () => !!effectiveGroupBy && buildGroupByTableData(effectiveGroupBy),
    [effectiveGroupBy, buildGroupByTableData],
  )

  const tableData =
    effectiveGroupBy && !isFlatFolderView && groupedTableData ? groupedTableData : defaultTableData

  const getEntityById = useCallback(
    (id: string, field: string = 'entityId'): EntityMap | undefined => {
      // defensive check to ensure id is a string
      if (typeof id !== 'string') {
        console.warn('getEntityById called with non-string id:', id)
        return undefined
      }
      // always parse the id to remove any suffixes
      // this can happen if the id is a group by id (we need to make the row id unique)
      const parsedId = parseRowId(id)
      if (foldersMap.has(parsedId)) {
        return foldersMap.get(parsedId)
      } else if (tasksMap.has(parsedId)) {
        return tasksMap.get(parsedId)
      } else if (entitiesMap.has(parsedId)) {
        return entitiesMap.get(parsedId)
      }

      // if we have not found the entity at all, double check through the maps using field (entityId)
      for (const [_, entity] of entitiesMap) {
        if (entity[field as keyof EntityMap] === parsedId) {
          return entity
        }
      }

      // Return undefined if not found
      return undefined
    },
    [foldersMap, tasksMap, entitiesMap],
  )

  // every row by id, sub rows included (e.g. for the parents a parent column edits)
  const rowsById = useMemo(() => {
    const map = new Map<string, TableRow>()
    const walk = (rows: TableRow[]) => {
      for (const row of rows) {
        map.set(row.id, row)
        if (row.subRows?.length) walk(row.subRows)
      }
    }
    walk(tableData)
    return map
  }, [tableData])
  const getRowById = useCallback((rowId: string) => rowsById.get(rowId), [rowsById])
  const tableId = useId()

  // rows marked read-only (TableRow.readOnly, or all with readOnly): every edit path skips them
  const isRowReadOnly = useCallback(
    (rowId: string) => !!readOnly || !!rowsById.get(rowId)?.readOnly,
    [readOnly, rowsById],
  )

  // get folder relationship functions
  const {
    getInheritedDependents,
    getChildrenEntities,
    findInheritedValueFromAncestors,
    findNonInheritedValues,
    getAncestorsOf,
  } = useFolderRelationships({
    entitiesMap,
    tasksMap,
    tasksByFolderMap,
    getEntityById,
    projectAttrib,
    attribFields: attribFields,
  })

  const toggleExpandAll: ProjectTableContextType['toggleExpandAll'] = useCallback(
    (rowIds, expandAll) => {
      const expandedState = typeof expanded === 'object' ? expanded : {}

      const newExpandedState = { ...expandedState }

      rowIds.forEach((rowId) => {
        // get all children of the rowId using tableData
        const childIds = getChildrenEntities(rowId).map((child) => child.id)
        // check if the rowId is expanded
        const isExpanded = expandedState[rowId] || false

        if (expandAll !== undefined ? !expandAll : isExpanded) {
          // collapse all children
          newExpandedState[rowId] = false
          childIds.forEach((id) => {
            newExpandedState[id] = false
          })
        } else {
          // expand all children
          newExpandedState[rowId] = true
          childIds.forEach((id) => {
            newExpandedState[id] = true
          })
        }
      })

      setExpanded(newExpandedState)
    },
    [expanded, getChildrenEntities, setExpanded],
  )

  const toggleExpands: ProjectTableContextType['toggleExpands'] = useCallback(
    (rowIds, expand) => {
      const expandedState = typeof expanded === 'object' ? expanded : {}
      const newExpandedState = { ...expandedState }

      rowIds.forEach((rowId) => {
        if (expand !== undefined) {
          // Use the provided expand parameter
          newExpandedState[rowId] = expand
        } else {
          // Toggle based on current state
          newExpandedState[rowId] = !expandedState[rowId]
        }
      })

      setExpanded(newExpandedState)
    },
    [expanded, setExpanded],
  )

  return (
    <ProjectTableContext.Provider
      value={{
        // from this context
        tableData,
        // forwarded on
        isInitialized,
        isLoading,
        error,
        softError,
        softErrorAction,
        attribFields,
        attribFieldsScoped,
        scopes,
        users,
        tasksMap,
        foldersMap,
        entitiesMap,
        fetchNextPage,
        onSyncData,
        groups,
        overrideGroupBy,
        queryFilters,
        loadingLinksEntityIds,
        isLoadingMoreGroups,
        // hierarchy
        showHierarchy,
        updateShowHierarchy,
        hierarchyOptions,
        hierarchyActive,
        // flat folder view
        isFlatFolderView,
        // expanded state
        expanded,
        setExpanded,
        toggleExpanded,
        updateExpanded,
        toggleExpandAll,
        toggleExpands,
        getEntityById,
        isRowReadOnly,
        getRowById,
        readOnly,
        tableId,
        // folder relationships
        getInheritedDependents,
        findInheritedValueFromAncestors,
        findNonInheritedValues,
        getAncestorsOf,
        // context menu
        contextMenuItems,
        // powerpack context
        powerpack,
        modules,
        // SubtasksManager
        SubtasksManager,
        // player
        playerOpen,
        onOpenPlayer,
        // views
        onResetView,
        hiddenListIds,
        onOpenFolder,
        // router hooks
        useParams,
        useNavigate,
        useLocation,
        useSearchParams,
        // redux
        dispatch,
      }}
    >
      {children}
    </ProjectTableContext.Provider>
  )
}
