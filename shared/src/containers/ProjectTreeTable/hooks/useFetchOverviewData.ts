import {
  useGetGroupedTasksListQuery,
  useGetOverviewTasksByFoldersQuery,
  useGetSearchFoldersQuery,
  useGetTasksListInfiniteInfiniteQuery,
  useGetTasksListQuery,
} from '@shared/api'
import type {
  FolderListItem,
  GetGroupedTasksListArgs,
  GetTasksListArgs,
  EntityGroup,
  QueryFilter,
} from '@shared/api'
import { useGroupedPagination } from '@shared/hooks/useGroupedPagination'
import { getGroupByDataType } from '@shared/util'
import { buildSortArgs } from '@shared/util/sortingHelpers'
import { EditorTaskNode, FolderNodeMap, MatchingFolder, TaskNodeMap } from '../types/table'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ExpandedState, SortingState } from '@tanstack/react-table'
import { determineLoadingTaskFolders } from '../utils/loadingUtils'
import type { LoadingTasks, SoftErrorAction } from '../types'
import { getFolderIdsToQueryFromExpanded } from '../utils/getFolderIdsToQueryFromExpanded'
import type { TasksByFolderMap } from '../types/table'
import type { TableGroupBy } from '../context/column-settings'
import { isGroupId, GROUP_BY_ID } from '../hooks/useBuildGroupByTableData'
import { getGroupQueries } from '../utils/getGroupQueries'
import { ProjectTableAttribute } from '../hooks/useAttributesList'
import type { ProjectTableModulesType } from '@shared/hooks/useGroupByRemoteModules'
import { getOverviewTaskSource } from '../utils/getOverviewTaskSource'
import { useEntityLinks } from './useEntityLinks'
import { useProjectFoldersContext, type OnSyncDataCallback } from '@shared/context'
import { debounce } from 'lodash'
import {
  refreshActiveAndPurgeOthers,
  refreshListsMembership,
  refreshOtherActiveQueriesOf,
} from '@shared/api'
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit'
import { getColumnSortKey } from '../buildTreeTableColumns'
import overviewApi from '@shared/api/queries/overview/getOverview'
import { hasUnqueriedFolders } from '@shared/api/queries/overview/queriedFolders'

// how long a folder must stay rendered in the viewport before its tasks are fetched.
// prevents firing a request per folder while the user is quickly scrolling past them.
const VISIBLE_FOLDERS_DEBOUNCE_MS = 300
const NO_IDS: string[] = []
const NO_TASKS: EditorTaskNode[] = []

type QueryFilterParams = {
  filter: QueryFilter | undefined
  filterString?: string
  search?: string
}

type useFetchOverviewDataData = {
  foldersMap: FolderNodeMap
  tasksMap: TaskNodeMap
  tasksByFolderMap: TasksByFolderMap
  error?: unknown // first task/folder load failure (e.g. corrupt filter), if any
  softError?: string // error for fetching tasks for expanded folders, if any
  softErrorAction?: SoftErrorAction
  isLoadingAll: boolean // the whole table is a loading state
  isLoadingMore: boolean // loading more tasks
  isLoadingMoreGroups: boolean
  loadingTasks: LoadingTasks // show number of loading tasks per folder or root
  loadingLinksEntityIds: Set<string> // entity IDs whose links are currently being fetched (not yet cached)
  fetchNextPage: (value?: string) => void
  onSyncData: OnSyncDataCallback
  // which of these folders and tasks the current filters and search show, asked from the server
  getFilterMatches: (entities: { folderIds: string[]; taskIds: string[] }) => Promise<Set<string>>
}

type Params = {
  projectName: string
  selectedFolders: string[] // folders selected in the slicer (hierarchy)
  excludeSelectedFolders?: boolean
  taskIds?: string[] // specific task IDs to filter by (from entity list slicer)
  taskFilters: QueryFilterParams // filters for tasks
  folderFilters: QueryFilterParams // filters for folders
  // shown even when the filters leave them out, e.g. what the user just created
  keepFolderIds?: string[]
  keepTaskIds?: string[]
  sorting: SortingState
  groupBy: TableGroupBy | undefined
  taskGroups: EntityGroup[]
  taskGroupsCount?: number // override for number of items per group
  expanded: ExpandedState
  showHierarchy: boolean
  isFlatFolderView?: boolean
  attribFields: ProjectTableAttribute[]
  /** @deprecated unused, the table no longer waits for the GroupSettings remote */
  modules?: ProjectTableModulesType
  skipFolderLinks?: boolean
  skipTaskLinks?: boolean
  /** @deprecated use skipFolderLinks and skipTaskLinks */
  skipLinks?: boolean
  showComments?: boolean // only fetch latestComments when the comments column is visible
  isLoadingViews?: boolean
  onCollapseAll?: () => void
  // entity ids currently rendered in the table's viewport (hierarchy mode only) - used to
  // scope task fetching to folders actually on screen, rather than every expanded folder
  visibleEntityIds?: string[]
  folderStatsArgs?: unknown
  taskStatsArgs?: unknown
  folderStatsUninitialized?: boolean
  taskStatsUninitialized?: boolean
  dispatch: ThunkDispatch<any, any, UnknownAction>
}

// sortBy and desc of the overview's task list queries
export const getTasksSortArgs = (sorting: SortingState, showHierarchy: boolean) =>
  buildSortArgs(
    sorting.map((sort) => ({
      key: getColumnSortKey(sort.id, showHierarchy, 'task')?.replace('_', '.'),
      desc: sort.desc,
    })),
  )

export const useFetchOverviewData = ({
  projectName,
  selectedFolders, // comes from the slicer
  excludeSelectedFolders = false,
  taskIds, // specific task IDs from entity list slicer
  taskFilters,
  folderFilters,
  keepFolderIds = NO_IDS,
  keepTaskIds = NO_IDS,
  sorting,
  groupBy,
  taskGroups = [],
  taskGroupsCount,
  expanded,
  showHierarchy,
  isFlatFolderView = false,
  attribFields,
  skipFolderLinks: skipFolderLinksProp,
  skipTaskLinks: skipTaskLinksProp,
  skipLinks,
  showComments = false,
  isLoadingViews = false,
  onCollapseAll,
  visibleEntityIds = [],
  folderStatsArgs,
  taskStatsArgs,
  folderStatsUninitialized,
  taskStatsUninitialized,
  dispatch,
}: Params): useFetchOverviewDataData => {
  const {
    folders,
    isLoading: isLoadingFolders,
    isUninitialized: isUninitializedFolders,
    getFolderById,
    getFolderIdsWithoutChildren,
  } = useProjectFoldersContext()

  const expandedParentIds = Object.entries(expanded)
    .filter(([, isExpanded]) => isExpanded)
    .filter(([id]) => !isGroupId(id)) // filter out the root folder
    .map(([id]) => id)

  const expandedFolderIdsToQuery = useMemo(
    () =>
      getFolderIdsToQueryFromExpanded({
        expanded,
        expandedParentIds,
        selectedFolders,
        excludeSelectedFolders,
        getFolderById,
        showHierarchy,
      }),
    [
      expanded,
      expandedParentIds,
      selectedFolders,
      excludeSelectedFolders,
      getFolderById,
      showHierarchy,
    ],
  )

  // Debounce the rendered viewport rows so fast scrolling doesn't fire a new
  // request for every folder scrolled past - only once it's settled on screen.
  const [debouncedVisibleEntityIds, setDebouncedVisibleEntityIds] =
    useState<string[]>(visibleEntityIds)

  const debouncedSetVisible = useMemo(
    () =>
      debounce((ids: string[]) => setDebouncedVisibleEntityIds(ids), VISIBLE_FOLDERS_DEBOUNCE_MS),
    [],
  )

  useEffect(() => {
    debouncedSetVisible(visibleEntityIds)
    return () => debouncedSetVisible.cancel()
  }, [visibleEntityIds, debouncedSetVisible])

  // In hierarchy mode, only fetch tasks for expanded folders that are currently
  // rendered in the viewport, instead of every expanded folder in the tree.
  // Not applied to flat folder view: rows there are top-level folders, not
  // nested paths, so there's no "off screen ancestor" case to guard against,
  // and filtering there would delay every row's expand-to-reveal-tasks interaction.
  const visibleFolderIdsToQuery = useMemo(() => {
    if (!showHierarchy || isFlatFolderView) {
      return expandedFolderIdsToQuery
    }
    const visibleIdsSet = new Set(debouncedVisibleEntityIds)
    return expandedFolderIdsToQuery.filter((id) => visibleIdsSet.has(id))
  }, [expandedFolderIdsToQuery, showHierarchy, isFlatFolderView, debouncedVisibleEntityIds])

  const expandedFoldersTasksArgs = useMemo(
    () => ({
      projectName,
      parentIds: visibleFolderIdsToQuery,
      filter: taskFilters.filterString,
      folderFilter: folderFilters.filterString,
      search: taskFilters.search,
      showComments,
    }),
    [
      projectName,
      visibleFolderIdsToQuery,
      taskFilters.filterString,
      folderFilters.filterString,
      taskFilters.search,
      showComments,
    ],
  )

  // QUERY
  const skipExpandedFoldersTasks =
    isLoadingViews || !visibleFolderIdsToQuery.length || (!showHierarchy && !isFlatFolderView)
  const {
    data: expandedFoldersTasks = [],
    isFetching: isFetchingExpandedFoldersTasks,
    error: expandedFoldersTasksError,
    isUninitialized: isUninitializedExpandedFoldersTasks,
  } = useGetOverviewTasksByFoldersQuery(expandedFoldersTasksArgs, {
    skip: skipExpandedFoldersTasks,
  })

  // All expanded folders share one cache entry, and RTK Query ignores new args for an entry while
  // it is fetching. Folders expanded during a request would never load, so request them after it.
  useEffect(() => {
    if (
      skipExpandedFoldersTasks ||
      isFetchingExpandedFoldersTasks ||
      expandedFoldersTasksError ||
      !hasUnqueriedFolders(expandedFoldersTasksArgs)
    )
      return
    dispatch(
      overviewApi.endpoints.getOverviewTasksByFolders.initiate(expandedFoldersTasksArgs, {
        subscribe: false,
      }),
    )
  }, [
    skipExpandedFoldersTasks,
    isFetchingExpandedFoldersTasks,
    expandedFoldersTasksError,
    expandedFoldersTasksArgs,
    dispatch,
  ])

  const skipFoldersByTaskFilter =
    (!taskFilters.filterString &&
      !folderFilters.filterString &&
      !taskFilters.search &&
      !folderFilters.search) ||
    !folders.length ||
    (!showHierarchy && !isFlatFolderView)

  const searchFoldersArgs = {
    projectName,
    folderSearchRequest: {
      taskFilter: taskFilters.filter?.conditions?.length ? taskFilters.filter : undefined,
      folderFilter: folderFilters.filter?.conditions?.length ? folderFilters.filter : undefined,
      search: taskFilters.search,
    },
  }

  // get folders that would be left if the filters were applied for tasks
  const {
    data: foldersByTaskFilter,
    isUninitialized,
    isLoading: isLoadingTasksFolders,
    isUninitialized: isUninitializedTasksFolders,
    error: searchFoldersError,
  } = useGetSearchFoldersQuery(searchFoldersArgs, {
    skip: isLoadingViews || skipFoldersByTaskFilter,
  })

  // tasks kept in the table whatever the filters say, so fetched without them
  const { data: keptTasksData } = useGetTasksListQuery(
    { projectName, taskIds: keepTaskIds, showComments },
    { skip: isLoadingViews || !keepTaskIds.length },
  )
  // the tasks of the last render: a kept task shown before its own query loads (e.g. the optimistic
  // row of a new task) stays while the filtered caches drop it
  const lastTasksMapRef = useRef<TaskNodeMap>(new Map())
  const keptTasks = useMemo(() => {
    // a skipped query keeps its last data
    if (!keepTaskIds.length) return NO_TASKS
    const fetchedTasks = new Map(keptTasksData?.tasks.map((task) => [task.id, task]))
    return keepTaskIds.flatMap((id) => {
      const task = fetchedTasks.get(id) ?? lastTasksMapRef.current.get(id)
      return task ? [task] : []
    })
  }, [keepTaskIds, keptTasksData])

  // kept folders, and the folders of kept tasks so they have a row to be under
  const keptFolderIds = useMemo(
    () => [...keepFolderIds, ...keptTasks.map((task) => task.folderId as string)],
    [keepFolderIds, keptTasks],
  )

  // create a list of folders that are current visible in the table
  // root folders are always visible
  // then a folder is visible if it's parent is expanded
  // plus any folder rendered in the viewport (flat folder view shows nested folders as top-level rows)
  const visibleFolders = useMemo(() => {
    const visibleSet = new Set<string>()
    const folderIds = new Set<string>()

    // Check each folder in the map
    folders.forEach((folder) => {
      folderIds.add(folder.id as string)
      // Root folders are always visible
      if (!folder.parentId) {
        visibleSet.add(folder.id)
        return
      }

      // Check if parent is expanded
      const parentId = folder.parentId as string
      const isRootFromSlicer = excludeSelectedFolders
        ? selectedFolders.includes(parentId)
        : selectedFolders.includes(folder.id as string)
      const expandedMap = expanded as Record<string, boolean>
      if (expandedMap[parentId] === true || isRootFromSlicer) {
        visibleSet.add(folder.id)
      }
    })

    for (const id of debouncedVisibleEntityIds) {
      if (folderIds.has(id)) visibleSet.add(id)
    }

    return visibleSet
  }, [
    debouncedVisibleEntityIds,
    folders,
    foldersByTaskFilter,
    skipFoldersByTaskFilter,
    expanded,
    selectedFolders,
    excludeSelectedFolders,
  ])

  const foldersLinks = useEntityLinks({
    projectName,
    entityType: 'folder',
    entityIds: visibleFolders,
    skip: isLoadingViews || (skipFolderLinksProp ?? skipLinks ?? false),
    priorityIds: debouncedVisibleEntityIds,
  })

  // create a map of folders by id for efficient lookups
  const foldersMap: FolderNodeMap = useMemo(() => {
    const map = new Map()

    const addExtraDataToFolder = (folder: FolderListItem) => {
      // add any extra data to folder
      const folderWithExtraData: MatchingFolder = {
        ...folder,
        entityId: folder.id,
        entityType: 'folder',
        links: foldersLinks.links.get(folder.id) || [],
      }
      return folderWithExtraData
    }

    // If we have task filters and folders to filter
    if (!isUninitialized && foldersByTaskFilter && folders.length) {
      // Create a set for efficient lookups of filtered folder IDs
      const relevantFolderIds = new Set<string>()

      // First pass: Add all folders from the task filter
      for (const folderId of foldersByTaskFilter) {
        relevantFolderIds.add(folderId)
      }
      for (const folderId of keptFolderIds) {
        relevantFolderIds.add(folderId)
      }

      // Create a map of folders by ID for parentId lookups
      const foldersByIdMap = new Map<string, (typeof folders)[0]>()
      for (const folder of folders) {
        foldersByIdMap.set(folder.id as string, folder)
      }

      // Second pass: Add all parent folders of filtered folders
      const addParents = (folderId: string) => {
        const folder = foldersByIdMap.get(folderId)
        if (folder && folder.parentId) {
          relevantFolderIds.add(folder.parentId as string)
          addParents(folder.parentId as string)
        }
      }

      // In flat folder view folders are shown as top-level rows — ancestors are
      // not needed and would bring in unrelated subtrees (e.g. showing the root
      // "assets" node which then exposes all its children).
      // In hierarchy mode ancestors ARE needed so the tree path is navigable.
      if (!isFlatFolderView) {
        const matchedIds = [...relevantFolderIds]
        for (const folderId of matchedIds) {
          addParents(folderId)
        }
      }

      // Third pass: Build the final map using only relevant folders
      for (const folder of folders) {
        if (relevantFolderIds.has(folder.id as string)) {
          map.set(folder.id as string, addExtraDataToFolder(folder))
        }
      }
    } else {
      // No filtering, include all folders
      for (const folder of folders) {
        map.set(folder.id as string, addExtraDataToFolder(folder))
      }
    }

    // Filter by selected folders (SLICER) if needed
    if (selectedFolders.length) {
      const selectedPaths = selectedFolders
        .map((id) => folders.find((folder) => folder.id === id)?.path)
        .filter(Boolean) as string[]
      // Create a new map that only contains selected folders and their children
      const filteredMap = new Map()

      // For each folder, check if it should be included
      map.forEach((folder, folderId) => {
        const folderPath = folder.path as string

        const isSelected = selectedPaths.includes(folderPath)

        // Include if it's a child of any selected folder
        const isChild = selectedPaths.some((selectedPath) =>
          folderPath.startsWith(selectedPath + '/'),
        )

        if (isChild || (isSelected && (!excludeSelectedFolders || isFlatFolderView))) {
          filteredMap.set(folderId, addExtraDataToFolder(folder))
        }
      })

      return filteredMap
    }

    return map
  }, [
    folders,
    foldersByTaskFilter,
    keptFolderIds,
    isUninitialized,
    selectedFolders,
    excludeSelectedFolders,
    foldersLinks.links,
    isFlatFolderView,
  ])

  // calculate partial loading states
  const loadingTasksForParents = useMemo(() => {
    if (isFetchingExpandedFoldersTasks) {
      return determineLoadingTaskFolders({
        expandedFoldersTasks,
        expandedParentIds,
        foldersMap,
      })
    } else return {}
  }, [isFetchingExpandedFoldersTasks, expandedFoldersTasks, expandedParentIds, foldersMap])

  const [tasksListCursor, setTasksListCursor] = useState('')

  // every time the sorting changes, reset the cursor
  useEffect(() => {
    if (tasksListCursor) setTasksListCursor('')
  }, [sorting, tasksListCursor])

  // Create sort params for infinite query
  const { sortBy: tasksSortBy, desc: tasksSortDesc } = getTasksSortArgs(sorting, showHierarchy)
  const tasksFolderIdsParams = selectedFolders.length
    ? Array.from(
        new Set([...foldersMap.keys(), ...(excludeSelectedFolders ? selectedFolders : [])]),
      )
    : undefined

  const selectedFolderIdsWithoutChildren = useMemo(
    () => getFolderIdsWithoutChildren(selectedFolders),
    [selectedFolders, getFolderIdsWithoutChildren],
  )

  const { source: taskSource, skipTasksList } = getOverviewTaskSource({
    showHierarchy,
    isFlatFolderView,
    isGrouped: !!groupBy,
    excludeSelectedFolders,
    hasSelectedFolders: selectedFolders.length > 0,
    hasTaskIds: !!taskIds?.length,
    isLoadingViews,
  })

  const getTasksListFolderIds = () => {
    if (taskIds?.length) {
      // we are getting specific task ids so we do not need to tasks based on folder ids
      return undefined
    } else if (selectedFolderIdsWithoutChildren?.length) {
      // we are in hierarchy slicer mode, so we return the selected folders
      return selectedFolderIdsWithoutChildren
    } else {
      return undefined
    }
  }

  const tasksListArgs: GetTasksListArgs = {
    projectName,
    filter: taskFilters.filterString,
    folderFilter: folderFilters.filterString,
    search: taskFilters.search,
    folderIds: getTasksListFolderIds(),
    taskIds: taskIds?.length ? taskIds : undefined,
    sortBy: tasksSortBy,
    desc: tasksSortDesc,
    showComments,
    includeFolderChildren: taskSource !== 'expandedFoldersAndTasksList',
  }

  // Use the new infinite query hook for tasks list with correct name
  const {
    data: tasksListInfiniteData,
    isLoading: isLoadingTasksList,
    error: tasksListError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage: isFetchingNextPageTasksList,
    isUninitialized: isUninitializedTasksList,
  } = useGetTasksListInfiniteInfiniteQuery(tasksListArgs, {
    skip: skipTasksList,
    initialPageParam: {
      cursor: '',
      desc: tasksSortDesc,
    },
  })

  // Extract tasks from infinite query data correctly
  const tasksList = useMemo(() => {
    if (!tasksListInfiniteData?.pages) return []
    return tasksListInfiniteData.pages.flatMap((page) => page.tasks || [])
  }, [tasksListInfiniteData?.pages])

  const { pageCounts: groupPageCounts, incrementPageCount } = useGroupedPagination({
    groups: taskGroups,
  })

  // for grouped tasks, we fetch all tasks for each group
  // we do this by building a list of groups with filters for that group
  const groupByDataType = getGroupByDataType(groupBy, attribFields)

  // get expanded group values from the expanded state
  // group IDs are formatted as `_GROUP_<value>` so we extract the values
  const expandedGroupValues = useMemo(() => {
    return Object.entries(expanded)
      .filter(([, isExpanded]) => isExpanded)
      .filter(([id]) => isGroupId(id))
      .map(([id]) => id.slice(GROUP_BY_ID.length))
  }, [expanded])

  const groupQueries: GetGroupedTasksListArgs['groups'] = useMemo(() => {
    if (!groupBy) return []

    const allGroupQueries = getGroupQueries({
      groups: taskGroups,
      // @ts-expect-error: filter is the same
      filters: taskFilters.filter,
      groupBy,
      groupPageCounts,
      dataType: groupByDataType,
    })

    // Only fetch tasks for groups that are expanded
    return allGroupQueries.filter((group) => expandedGroupValues.includes(group.value))
  }, [
    groupBy,
    taskGroups,
    groupPageCounts,
    groupByDataType,
    taskFilters.filter,
    expandedGroupValues,
  ])

  const groupTasksArgs: GetGroupedTasksListArgs = {
    projectName,
    groups: groupQueries,
    sortBy: tasksSortBy,
    desc: tasksSortDesc,
    search: taskFilters.search,
    folderFilter: folderFilters.filterString,
    folderIds: tasksFolderIdsParams,
    groupCount: taskGroupsCount,
    showComments,
  }

  const {
    data: { tasks: groupTasks = [] } = {},
    isFetching: isFetchingGroupedTasks,
    isUninitialized: isUninitializedGroupedTasks,
    error: groupedTasksError,
  } = useGetGroupedTasksListQuery(groupTasksArgs, {
    skip: isLoadingViews || !groupBy || !groupQueries.length,
  })

  const sourceTasks = useMemo(() => {
    switch (taskSource) {
      case 'tasksList':
        return tasksList
      case 'expandedFolders':
        return expandedFoldersTasks
      case 'expandedFoldersAndTasksList':
        return [...expandedFoldersTasks, ...tasksList]
      case 'groups':
        return groupTasks
    }
  }, [taskSource, tasksList, expandedFoldersTasks, groupTasks])

  // add the kept tasks the filters left out (not to groups: a grouped row needs its group)
  const resolvedTasks = useMemo(() => {
    if (!keptTasks.length || taskSource === 'groups') return sourceTasks
    const sourceTaskIds = new Set(sourceTasks.map((task) => task.id))
    const missingTasks = keptTasks.filter((task) => !sourceTaskIds.has(task.id))
    return missingTasks.length ? [...sourceTasks, ...missingTasks] : sourceTasks
  }, [sourceTasks, keptTasks, taskSource])

  // Get visible tasks for link fetching
  const visibleTasks = useMemo(() => {
    return new Set(resolvedTasks.map((task) => task.id))
  }, [resolvedTasks])

  const tasksLinks = useEntityLinks({
    projectName,
    entityType: 'task',
    entityIds: visibleTasks,
    skip: isLoadingViews || (skipTaskLinksProp ?? skipLinks ?? false),
    priorityIds: debouncedVisibleEntityIds,
  })

  const loadingLinksEntityIds = useMemo(
    () => new Set([...foldersLinks.loadingIds, ...tasksLinks.loadingIds]),
    [foldersLinks.loadingIds, tasksLinks.loadingIds],
  )

  const handleFetchNextPage = (group?: string) => {
    if (groupBy) {
      // Ungrouped is never seeded into pageCounts, so don't gate on key presence
      // one page at a time: the grouped query refetches every expanded group
      if (group && !isFetchingGroupedTasks) {
        incrementPageCount(group)
      }
    } else if (hasNextPage) {
      fetchNextPage()
    }
  }

  // tasksMaps is a map of tasks by task ID
  // tasksByFolderMap is a map of tasks by folder ID
  const { tasksMap, tasksByFolderMap } = useMemo(() => {
    const tasksMap: TaskNodeMap = new Map()
    const tasksByFolderMap: TasksByFolderMap = new Map()

    const addExtraDataToTask = (task: EditorTaskNode) => ({
      ...task,
      entityId: task.id,
      entityType: 'task' as const,
      links: tasksLinks.links.get(task.id) || [],
    })

    for (const task of resolvedTasks) {
      const taskId = task.id as string

      if (tasksMap.has(taskId)) {
        // merge specific data if the task already exists
        const existingTask = tasksMap.get(taskId) as EditorTaskNode
        const currentTask = addExtraDataToTask(task)
        const mergedTask = {
          ...existingTask,
          ...currentTask,
          groups: [...(existingTask.groups || []), ...(currentTask.groups || [])],
        }

        tasksMap.set(taskId, mergedTask)
      } else {
        tasksMap.set(taskId, addExtraDataToTask(task))
      }
    }

    // A task goes under the folder of its merged data only. resolvedTasks can contain the same task
    // twice, from sources that briefly disagree on its folder (e.g. right after a move), and two
    // rows with the same id would leave one behind in the table.
    for (const [taskId, task] of tasksMap) {
      const folderId = task.folderId as string
      const folderTaskIds = tasksByFolderMap.get(folderId)
      if (folderTaskIds) folderTaskIds.push(taskId)
      else tasksByFolderMap.set(folderId, [taskId])
    }

    return { tasksMap, tasksByFolderMap }
  }, [resolvedTasks, tasksLinks.links])
  lastTasksMapRef.current = tasksMap

  // When entity list provides specific task IDs, filter folders to only those containing tasks
  const filteredFoldersMap: FolderNodeMap = useMemo(() => {
    if (!taskIds?.length || !tasksByFolderMap.size) return foldersMap

    const relevantFolderIds = new Set<string>()

    // Add all folders that contain selected tasks
    for (const folderId of tasksByFolderMap.keys()) {
      relevantFolderIds.add(folderId)
    }

    // Add parent folders for proper tree display
    const addParents = (folderId: string) => {
      const folder = foldersMap.get(folderId)
      if (folder && folder.parentId) {
        const parentId = folder.parentId as string
        if (!relevantFolderIds.has(parentId)) {
          relevantFolderIds.add(parentId)
          addParents(parentId)
        }
      }
    }

    for (const folderId of relevantFolderIds) {
      addParents(folderId)
    }

    const filtered = new Map() as FolderNodeMap
    for (const [id, folder] of foldersMap) {
      if (relevantFolderIds.has(id)) {
        filtered.set(id, folder)
      }
    }

    return filtered
  }, [foldersMap, tasksByFolderMap, taskIds])

  const onSyncData: OnSyncDataCallback = async (updates = []) => {
    const isFullSync = updates.length === 0
    const hasFolderUpdates = updates.some((update) => update.topic.startsWith('entity.folder.'))
    const hasTaskUpdates = updates.some((update) => update.topic.startsWith('entity.task.'))

    const queriesToRefresh: { endpointName: string; args: unknown }[] = []
    if ((isFullSync || hasFolderUpdates) && !isUninitializedFolders) {
      queriesToRefresh.push({
        endpointName: 'getFolderList',
        args: { projectName, attrib: true },
      })
    }
    if ((isFullSync || hasFolderUpdates || hasTaskUpdates) && !isUninitializedTasksFolders) {
      queriesToRefresh.push({ endpointName: 'getSearchFolders', args: searchFoldersArgs })
    }
    if ((isFullSync || hasTaskUpdates) && !isUninitializedExpandedFoldersTasks) {
      queriesToRefresh.push({
        endpointName: 'getOverviewTasksByFolders',
        args: expandedFoldersTasksArgs,
      })
    }
    if ((isFullSync || hasTaskUpdates) && !isUninitializedTasksList) {
      queriesToRefresh.push({ endpointName: 'getTasksListInfinite', args: tasksListArgs })
    }
    if ((isFullSync || hasTaskUpdates) && !isUninitializedGroupedTasks) {
      queriesToRefresh.push({ endpointName: 'getGroupedTasksList', args: groupTasksArgs })
    }
    if ((isFullSync || hasFolderUpdates) && !folderStatsUninitialized && folderStatsArgs) {
      queriesToRefresh.push({ endpointName: 'GetFolderColumnStats', args: folderStatsArgs })
    }
    if ((isFullSync || hasTaskUpdates) && !taskStatsUninitialized && taskStatsArgs) {
      queriesToRefresh.push({ endpointName: 'GetTaskColumnStats', args: taskStatsArgs })
    }
    if ((isFullSync || hasFolderUpdates) && !foldersLinks.isUninitialized) {
      queriesToRefresh.push({ endpointName: 'getEntityLinks', args: foldersLinks.args })
    }
    if ((isFullSync || hasTaskUpdates) && !tasksLinks.isUninitialized) {
      queriesToRefresh.push({ endpointName: 'getEntityLinks', args: tasksLinks.args })
    }

    // refresh the active queries
    await Promise.all([
      ...queriesToRefresh.map(({ endpointName, args }) =>
        dispatch(
          refreshActiveAndPurgeOthers(endpointName, args, {
            refreshOtherActiveQueries: false,
          }),
        ).unwrap(),
      ),
      // the Lists and Review sessions columns
      isFullSync && dispatch(refreshListsMembership(projectName)),
    ])

    // then later on refresh any other caches
    dispatch(refreshOtherActiveQueriesOf(queriesToRefresh))
    // with no folder expanded the query above never ran, but another cache of its endpoint can
    // be showing tasks (task columns)
    if ((isFullSync || hasTaskUpdates) && isUninitializedExpandedFoldersTasks) {
      dispatch(
        refreshOtherActiveQueriesOf([
          { endpointName: 'getOverviewTasksByFolders', args: expandedFoldersTasksArgs },
        ]),
      )
    }
  }

  const getFilterMatches: useFetchOverviewDataData['getFilterMatches'] = async ({
    folderIds,
    taskIds: matchTaskIds,
  }) => {
    const isFiltered =
      !!taskFilters.filterString ||
      !!folderFilters.filterString ||
      !!taskFilters.search ||
      !!folderFilters.search
    // folders are only rows of the hierarchy and the flat folder view
    const checkFolders = isFiltered && (showHierarchy || isFlatFolderView)
    const [matchingFolderIds, matchingTasks] = await Promise.all([
      checkFolders && folderIds.length
        ? // also refreshes the table's own folder search, which a new folder may now be in
          dispatch(
            overviewApi.endpoints.getSearchFolders.initiate(searchFoldersArgs, {
              subscribe: false,
              forceRefetch: true,
            }),
          ).unwrap()
        : folderIds,
      isFiltered && matchTaskIds.length
        ? dispatch(
            overviewApi.endpoints.GetTasksList.initiate(
              {
                projectName,
                taskIds: matchTaskIds,
                filter: taskFilters.filterString,
                folderFilter: folderFilters.filterString,
                search: taskFilters.search,
              },
              { subscribe: false, forceRefetch: true },
            ),
          )
            .unwrap()
            .then((result) => result.tasks)
        : matchTaskIds.map((id) => ({ id })),
    ])
    const matchingIds = new Set([...matchingFolderIds, ...matchingTasks.map((task) => task.id)])
    return new Set([...folderIds, ...matchTaskIds].filter((id) => matchingIds.has(id)))
  }

  const error = tasksListError || searchFoldersError || groupedTasksError

  const softErrorAction = useMemo<SoftErrorAction | undefined>(() => {
    if (expandedFoldersTasksError && onCollapseAll) {
      return {
        label: 'Collapse all folders',
        icon: 'restart_alt',
        callback: onCollapseAll,
      }
    }
    return undefined
  }, [expandedFoldersTasksError, onCollapseAll])

  return {
    foldersMap: filteredFoldersMap,
    tasksMap: tasksMap,
    tasksByFolderMap: tasksByFolderMap,
    error,
    // @ts-expect-error: softError is a string
    softError: expandedFoldersTasksError?.error, // this is separate as we should still show the folders table so the user can make changes
    softErrorAction,
    isLoadingAll: isLoadingViews || isLoadingFolders || isLoadingTasksList || isLoadingTasksFolders, // these all show a full loading state
    isLoadingMore: isFetchingNextPageTasksList,
    isLoadingMoreGroups: !!groupBy && isFetchingGroupedTasks,
    loadingTasks: loadingTasksForParents,
    loadingLinksEntityIds,
    fetchNextPage: handleFetchNextPage,
    onSyncData,
    getFilterMatches,
  }
}
