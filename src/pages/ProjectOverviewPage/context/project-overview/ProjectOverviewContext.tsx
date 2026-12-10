// React imports
import { useCallback, useMemo, useRef, useState } from 'react'

// Third-party libraries
import { ExpandedState } from '@tanstack/react-table'
import { OverviewSettings } from '@shared/api'

// Shared components and hooks
import { useSessionStorage, useGetEntityGroups } from '@shared/hooks'

// Shared ProjectTreeTable
import {
  useProjectDataContext,
  useFetchOverviewData,
  useQueryFilters,
  buildQueryFilters,
  useEntitiesMap,
  useSelectedFolders,
  resolveSlicerFolders,
  scopeIdsToFolders,
  useScopedAttributeFields,
  useExpandedState,
  createLocalStorageKey,
  ProjectOverviewProviderProps,
  useColumnSettingsContext,
  checkColumnVisibility,
  ProjectTableStateContext,
  toTableStateFilters,
  nonEmptyIds,
  useTableStateConsumers,
} from '@shared/containers/ProjectTreeTable'
import type { ContextMenuItemConstructors } from '@shared/containers/ProjectTreeTable'

// Views hooks
import {
  useLinkColumnsVisibility,
  useOverviewViewSettings,
  useViewsContext,
  useViewUpdateHelper,
} from '@shared/containers'

// Local context and hooks
import { useSelectedEntityIds, useSlicerPanelSelections } from '@shared/containers/Slicer'
import { useProjectOverviewStats } from '../../hooks/useProjectOverviewStats'
import { useNewEntitiesFeedback } from '../../hooks/useNewEntitiesFeedback'
import { useProjectContext, useProjectFoldersContext } from '@shared/context'
import { splitClientFiltersByScope, splitFiltersByScope } from '@shared/components'
import { splitAdvancedFilterByScope } from '@shared/containers/ProjectTreeTable/utils/advancedFilter'
import { ProjectOverviewContext } from './ProjectOverviewContextInstance'
import { useAppDispatch } from '@state/store'
import useOverviewContextMenu from '../../hooks/useOverviewContextMenu'
import type { MultiEntityMoveData, OpenMoveDialog } from '@shared/containers/MoveEntityDialog'
import { getRequestErrorString } from '@shared/util'
import type { ProjectTableState } from '@ynput/ayon-addon'

export const ProjectOverviewProvider = ({
  children,
  page = 'overview',
}: ProjectOverviewProviderProps) => {
  const dispatch = useAppDispatch()

  // Get project data from the new context
  const { projectName, ...projectInfo } = useProjectContext()
  const { attribFields, users, isInitialized, isLoading: isLoadingData } = useProjectDataContext()

  const { getChildFolderIds } = useProjectFoldersContext()

  const {
    sorting,
    groupBy: panelGroupBy,
    defaultColumnVisibility,
    columnVisibility,
  } = useColumnSettingsContext()

  const {
    sliceSelections,
    sliceFilters,
    searchFolderIds,
    getCountsSearchFolderIds,
    isLicensePending,
  } = useSlicerPanelSelections(attribFields)

  // filter out attribFields by scope
  const scopedAttribFields = useScopedAttributeFields({
    attribFields,
    allowedScopes: ['task', 'folder'],
  })

  const [expanded, setExpanded] = useSessionStorage<ExpandedState>(
    createLocalStorageKey(page, 'expanded', projectName),
    {},
  )

  const { updateExpanded, toggleExpanded, expandedIds } = useExpandedState({
    expanded,
    setExpanded,
  })

  const [movingEntities, setMovingEntities] = useState<MultiEntityMoveData | null>(null)
  const openMoveDialog = useCallback<OpenMoveDialog>((data) => {
    setMovingEntities('entities' in data ? data : { entities: [data] })
  }, [])
  const closeMoveDialog = useCallback(() => {
    setMovingEntities(null)
  }, [])

  // view context and update helper
  const { viewSettings, isLoadingViews } = useViewsContext()
  const { updateViewSettings } = useViewUpdateHelper()

  // View mode derived purely from server viewSettings — no localStorage, no sync effect.
  // undefined = view settings not loaded yet (dropdown stays empty)
  // null = hierarchy, 'none' = flat list, other string = groupBy field id ('folderType', 'status', 'folder', ...)
  const overviewShowHierarchy = (viewSettings as OverviewSettings | undefined)?.showHierarchy
  const overviewGroupBy = (viewSettings as OverviewSettings | undefined)?.groupBy
  const viewGroupBy = useMemo<string | null | undefined>(() => {
    // Before first load, do not assume any grouping — the dropdown must stay
    // empty so the user doesn't see a "Hierarchy" flicker while the saved
    // view is still being fetched.
    if (isLoadingViews || !viewSettings) return undefined
    const showHierarchy = overviewShowHierarchy ?? true
    if (showHierarchy) return null
    if (overviewGroupBy) return overviewGroupBy
    return 'none'
  }, [isLoadingViews, viewSettings, overviewShowHierarchy, overviewGroupBy])

  // Derive desc directly from panel groupBy (single source of truth — no separate state)
  const viewGroupByDesc = panelGroupBy?.desc ?? false

  const {
    onUpdateHierarchy: _updateShowHierarchy,
    onUpdateGroupBy: _updateGroupByAtomic,
    filters: queryFilters,
    onUpdateFilters: setQueryFilters,
    advancedFilter,
    onUpdateAdvancedFilter: setAdvancedFilter,
  } = useOverviewViewSettings({ viewSettings, updateViewSettings })

  const { onLinkColumnsVisibleChange, isLinkColumnShown } = useLinkColumnsVisibility(
    projectInfo.linkTypes,
  )

  // entity ids currently rendered in the table's viewport, reported by ProjectTreeTable
  const [visibleEntityIds, setVisibleEntityIds] = useState<string[]>([])

  // comments are the heaviest field to resolve, so only fetch them when the column is shown
  const showComments = useMemo(
    () => checkColumnVisibility(columnVisibility, 'comments', defaultColumnVisibility),
    [columnVisibility, defaultColumnVisibility],
  )

  // Derive effective showHierarchy from viewGroupBy.
  // null = explicit hierarchy, undefined = not loaded yet — both default to
  // hierarchy-style fetching to avoid firing a flat-list query against an
  // empty config during the initial load window.
  const showHierarchy = viewGroupBy === null || viewGroupBy === undefined

  // Flat folder view: shows all folders flat, each expandable to reveal tasks
  const isFlatFolderView = viewGroupBy === 'folder'

  // User action handler — writes to server via ONE atomic PATCH. Previously split
  // into `_updateShowHierarchy` + `updateGroupBy`, which fired two requests that
  // both captured the same pre-update viewSettings snapshot; the second silently
  // reverted the first's showHierarchy change (race).
  const updateViewGroupBy = useCallback(
    (newViewGroupBy: string | null, desc?: boolean) => {
      if (newViewGroupBy === null) {
        _updateGroupByAtomic(undefined, true, undefined)
      } else if (newViewGroupBy === 'none') {
        _updateGroupByAtomic(undefined, false, undefined)
      } else {
        // 'folder' persists as groupBy sentinel so reload distinguishes it
        // from 'none'. ProjectTableProvider skips grouping when isFlatFolderView.
        _updateGroupByAtomic(newViewGroupBy, false, desc ?? viewGroupByDesc)
      }
    },
    [_updateGroupByAtomic, viewGroupByDesc],
  )

  const updateShowHierarchy = useCallback(
    (newShowHierarchy: boolean) => {
      _updateShowHierarchy(newShowHierarchy)
    },
    [_updateShowHierarchy],
  )

  // Build the effective groupBy for data fetching from the view dropdown
  // This is independent from the Customize panel's groupBy
  // For flat folder view, we don't need a groupBy — it uses hierarchy-style task fetching
  const viewGroupByObj = useMemo(
    () =>
      viewGroupBy && viewGroupBy !== 'none' && !isFlatFolderView
        ? { id: viewGroupBy, desc: viewGroupByDesc }
        : undefined,
    [viewGroupBy, isFlatFolderView, viewGroupByDesc],
  )

  // GET GROUPING — use viewGroupBy for the top-level dropdown grouping
  // folderType can only be used with entity type 'folder'
  // viewGroupByObj is already undefined for flat folder view, so no extra guard needed
  const groupingEntityType = viewGroupBy === 'folderType' ? 'folder' : 'task'
  const {
    groups: taskGroups,
    error: groupingError,
    isLoading: isLoadingGroups,
  } = useGetEntityGroups({
    groupBy: viewGroupByObj,
    projectName,
    entityType: groupingEntityType,
  })

  // Stable default filter to prevent unnecessary re-renders
  const EMPTY_FILTER = useMemo(() => ({ conditions: [] }), [])

  // Separate the combined filters into task and folder filters
  const { task: taskFilter = EMPTY_FILTER, folder: folderFilter = EMPTY_FILTER } = useMemo(() => {
    return splitFiltersByScope(
      queryFilters,
      ['task', 'folder'],
      { fallbackScope: 'task' },
      {
        // Map filter IDs that don't have scope prefix to their scope
        taskType: 'task',
        assignees: 'task',
        folderType: 'folder',
      },
    )
  }, [queryFilters])

  // The advanced filter per scope, merged into every filter built below
  const { task: advancedTaskFilter, folder: advancedFolderFilter } = useMemo(
    () => splitAdvancedFilterByScope(advancedFilter, ['task', 'folder'], 'task'),
    [advancedFilter],
  )

  // Separate slicer filters into different types
  const validScopes: ('task' | 'folder')[] = ['task', 'folder']
  const attribScopeMap = useMemo(
    () =>
      attribFields.reduce<Record<string, string>>((acc, field) => {
        const scope = validScopes.find((s) => field.scope?.includes(s))
        if (scope) acc[`attrib.${field.name}`] = scope
        return acc
      }, {}),
    [attribFields],
  )

  const { task: slicerTaskFilters, folder: slicerFolderFilters } = useMemo(() => {
    return splitClientFiltersByScope(sliceFilters, validScopes, {
      status: 'task', // status defaults to task for overview
      taskType: 'task',
      assignees: 'task',
      folderType: 'folder',
      ...attribScopeMap,
    })
  }, [sliceFilters, attribScopeMap])

  // Combine slicer filters with task/folder filters
  const combinedTaskFilter = useQueryFilters({
    queryFilters: taskFilter,
    advancedFilter: advancedTaskFilter,
    sliceFilters: slicerTaskFilters,
    config: { searchKey: 'name' },
  })
  // folder names stay filter conditions: the folder search of the table (REST folder search) and
  // the task queries (folderFilter) have no folder text search, so a search would be dropped there
  const combinedFolderFilter = useQueryFilters({
    queryFilters: folderFilter,
    advancedFilter: advancedFolderFilter,
    sliceFilters: slicerFolderFilters,
  })

  // Use the shared hook to handle filter logic (for backward compatibility)
  const queryFiltersResult = useQueryFilters({
    queryFilters,
    sliceFilters,
    config: { searchKey: 'name' },
  })

  // Resolve entity list selections to IDs
  const {
    entityIds,
    rawEntityIds,
    parentMaps,
    isLoading: isResolvingListIds,
  } = useSelectedEntityIds({
    slices: sliceSelections,
    projectName,
  })

  const { selectedFolders, folderScope, listPanelSelected } = useSelectedFolders({
    slices: sliceSelections,
    entityListFolderIds: entityIds.folderIds,
    getChildFolderIds,
    searchFolderIds,
  })

  // list tasks narrowed to the hierarchy panel's subtree
  const selectedTaskIds = useMemo(
    () => scopeIdsToFolders(rawEntityIds.taskIds, parentMaps.taskFolderIds, folderScope),
    [rawEntityIds.taskIds, parentMaps, folderScope],
  )

  // what the table shows, for addon slots: the values the queries below are built from
  const hasTableStateConsumers = useTableStateConsumers()
  const tableState = useMemo<ProjectTableState | undefined>(() => {
    if (!hasTableStateConsumers) return undefined
    return {
      entityType: 'task',
      filters: toTableStateFilters({
        task: combinedTaskFilter.filter,
        folder: combinedFolderFilter.filter,
      }),
      search: combinedTaskFilter.search || undefined,
      // the queries send the selected roots and the server adds their descendants
      folderIds: nonEmptyIds(getChildFolderIds(selectedFolders, true)),
      ids: selectedTaskIds.length ? { task: selectedTaskIds } : undefined,
      showHierarchy,
      groupBy: viewGroupByObj,
    }
  }, [
    hasTableStateConsumers,
    combinedTaskFilter.filter,
    combinedTaskFilter.search,
    combinedFolderFilter.filter,
    selectedFolders,
    getChildFolderIds,
    selectedTaskIds,
    showHierarchy,
    viewGroupByObj,
  ])

  const contextMenuItems: ContextMenuItemConstructors = useOverviewContextMenu({
    openMoveDialog,
    tableState,
  })

  // Slicer value counts: each panel's args exclude its OWN filter (so a selected
  // value keeps its siblings' true counts) but keep every other panel's filter
  // plus the hierarchy/entity-list ids — facet counts that match the filtered
  // table. With nothing selected all panels produce identical args, so their
  // stats queries collapse onto one shared cache entry.
  const getSlicerCountsArgs = useCallback(
    (sliceType: string) => {
      const otherSliceFilters = sliceFilters.filter((f) => f.id !== sliceType)
      const { task: otherTaskFilters, folder: otherFolderFilters } = splitClientFiltersByScope(
        otherSliceFilters,
        ['task', 'folder'],
        {
          status: 'task',
          taskType: 'task',
          assignees: 'task',
          folderType: 'folder',
          ...attribScopeMap,
        },
      )
      const countsTaskFilter = buildQueryFilters({
        queryFilters: taskFilter,
        advancedFilter: advancedTaskFilter,
        sliceFilters: otherTaskFilters,
        config: { searchKey: 'name' },
      })
      const countsFolderFilter = buildQueryFilters({
        queryFilters: folderFilter,
        advancedFilter: advancedFolderFilter,
        sliceFilters: otherFolderFilters,
      })
      // a panel's own search leaving nothing must not zero its own counts
      const countsSearchFolderIds = getCountsSearchFolderIds(sliceType)
      const countsFolders =
        countsSearchFolderIds === searchFolderIds
          ? selectedFolders
          : resolveSlicerFolders(
              sliceSelections,
              entityIds.folderIds,
              getChildFolderIds,
              countsSearchFolderIds,
            ).selectedFolders
      return {
        projectName,
        filter: countsTaskFilter.filterString || undefined,
        folderFilter: countsFolderFilter.filterString || undefined,
        search: countsTaskFilter.search || undefined,
        folderIds: countsFolders.length ? countsFolders : undefined,
        taskIds: selectedTaskIds.length ? selectedTaskIds : undefined,
      }
    },
    [
      sliceFilters,
      attribScopeMap,
      taskFilter,
      folderFilter,
      advancedTaskFilter,
      advancedFolderFilter,
      projectName,
      selectedFolders,
      selectedTaskIds,
      getCountsSearchFolderIds,
      searchFolderIds,
      sliceSelections,
      entityIds.folderIds,
      getChildFolderIds,
    ],
  )

  const {
    folderStats,
    taskStats,
    folderStatsLoading,
    taskStatsLoading,
    folderStatsError,
    taskStatsError,
    folderStatsArgs,
    taskStatsArgs,
    isUninitializedFolderStats,
    isUninitializedTaskStats,
  } = useProjectOverviewStats({
    folderFilter: combinedFolderFilter.filterString,
    taskFilter: combinedTaskFilter.filterString,
    folderSearch: combinedFolderFilter.search,
    taskSearch: combinedTaskFilter.search,
    selectedFolders,
    selectedTaskIds,
    showHierarchy,
    isFlatFolderView,
    excludeSelectedFolders: !listPanelSelected,
  })

  // folders and tasks the user creates show while they are highlighted, whatever the filters
  const fetchedRef = useRef<{
    getFilterMatches: ReturnType<typeof useFetchOverviewData>['getFilterMatches']
    entitiesMap: ReturnType<typeof useEntitiesMap>
  }>()
  const newEntities = useNewEntitiesFeedback({
    projectName,
    filtersKey: JSON.stringify([
      combinedTaskFilter.filterString || '',
      combinedTaskFilter.search || '',
      combinedFolderFilter.filterString || '',
      combinedFolderFilter.search || '',
    ]),
    canClearFilters: !!queryFilters?.conditions?.length,
    // set below, once the data is fetched
    getFilterMatches: (entities) => fetchedRef.current!.getFilterMatches(entities),
    getEntityLabel: (id) => {
      const entity = fetchedRef.current?.entitiesMap.get(id)
      return entity ? entity.label || entity.name : undefined
    },
    onClearFilters: () => setQueryFilters({}),
  })

  // DATA FETCHING
  const {
    foldersMap,
    tasksMap,
    tasksByFolderMap,
    fetchNextPage,
    onSyncData,
    isLoadingAll,
    isLoadingMore,
    isLoadingMoreGroups,
    loadingTasks,
    loadingLinksEntityIds,
    error: dataError,
    softError,
    softErrorAction,
    getFilterMatches,
  } = useFetchOverviewData({
    projectName,
    selectedFolders,
    // hierarchy ids are scope roots (excluded from rows); list ids are results
    excludeSelectedFolders: !listPanelSelected,
    taskIds: selectedTaskIds,
    taskFilters: {
      filter: combinedTaskFilter.filter as any,
      filterString: combinedTaskFilter.filterString,
      search: combinedTaskFilter.search,
    },
    folderFilters: {
      filter: combinedFolderFilter.filter as any,
      filterString: combinedFolderFilter.filterString,
      search: combinedFolderFilter.search,
    },
    keepFolderIds: newEntities.keepFolderIds,
    keepTaskIds: newEntities.keepTaskIds,
    expanded,
    sorting: sorting,
    groupBy: viewGroupByObj,
    taskGroups,
    showHierarchy,
    isFlatFolderView,
    attribFields,
    skipFolderLinks: !isLinkColumnShown('primary', 'folder'),
    skipTaskLinks: !isLinkColumnShown('primary', 'task'),
    showComments,
    isLoadingViews: isLoadingViews || isLicensePending || isResolvingListIds,
    onCollapseAll: () => setExpanded({}),
    visibleEntityIds,
    folderStatsArgs,
    taskStatsArgs,
    folderStatsUninitialized: isUninitializedFolderStats,
    taskStatsUninitialized: isUninitializedTaskStats,
    dispatch,
  })

  // combine foldersMap and tasksMap into a single map
  const entitiesMap = useEntitiesMap({ foldersMap, tasksMap })
  fetchedRef.current = { getFilterMatches, entitiesMap }
  const error =
    getRequestErrorString(groupingError) || getRequestErrorString(dataError) || undefined

  return (
    <ProjectOverviewContext.Provider
      value={{
        isInitialized: isInitialized,
        isLoading: isLoadingAll || isLoadingData || isLoadingGroups,
        isLoadingMore,
        isLoadingMoreGroups,
        loadingTasks,
        error,
        softError, // shows a warning banner but doesn't block the table from rendering
        softErrorAction,
        // @ts-expect-error: projectInfo is typed as ProjectInfo | undefined, but the context expects ProjectInfo. This is safe because we check isInitialized above.
        projectInfo,
        attribFields: scopedAttribFields,
        users,
        projectName,
        tasksMap,
        foldersMap,
        entitiesMap,
        tasksByFolderMap,
        fetchNextPage,
        onSyncData,
        folderStats,
        taskStats,
        folderStatsLoading,
        taskStatsLoading,
        folderStatsError,
        taskStatsError,
        taskStatsArgs,
        taskGroups,
        // new folders and tasks: scrolled to, highlighted and shown whatever the filters
        onEntitiesCreated: newEntities.onEntitiesCreated,
        highlightedRows: newEntities.highlightedRows,
        scrollToRowId: newEntities.scrollToRowId,
        rowsToSelect: newEntities.rowsToSelect,
        onScrolledToRow: newEntities.onScrolledToRow,
        // Separate task and folder filters
        taskFilters: {
          filter: combinedTaskFilter.filter,
          filterString: combinedTaskFilter.filterString,
          search: combinedTaskFilter.search,
        },
        folderFilters: {
          filter: combinedFolderFilter.filter,
          filterString: combinedFolderFilter.filterString,
          search: combinedFolderFilter.search,
        },
        getSlicerCountsArgs,
        selectedFolders,
        selectedTaskIds,
        // Backward compatibility for ProjectTableProvider (uses taskFilters)
        queryFilters: {
          filter: combinedTaskFilter.filter,
          filterString: combinedTaskFilter.filterString,
          search: combinedTaskFilter.search,
        },
        setQueryFilters,
        advancedFilter,
        setAdvancedFilter,
        // Additional filter contexts for dual filtering system
        combinedFilters: queryFiltersResult.combinedFilters,
        displayFilters: queryFiltersResult.displayFilters,
        // hierarchy
        showHierarchy,
        updateShowHierarchy,
        // view mode grouping (top-level dropdown)
        viewGroupBy,
        viewGroupByDesc,
        updateViewGroupBy,
        // flat folder view
        isFlatFolderView,
        // expanded state
        expanded,
        expandedIds,
        toggleExpanded,
        updateExpanded,
        setExpanded,
        onLinkColumnsVisibleChange,
        loadingLinksEntityIds,
        visibleEntityIds,
        setVisibleEntityIds,
        contextMenuItems,
        movingEntities,
        closeMoveDialog,
      }}
    >
      <ProjectTableStateContext.Provider value={tableState}>
        {children}
      </ProjectTableStateContext.Provider>
    </ProjectOverviewContext.Provider>
  )
}
