import {
  queriedFoldersRegistry,
  getCacheKey,
  markFoldersAsQueried,
  getQueriedFolders,
} from './queriedFolders'
import {
  gqlApi,
  GetTasksByParentQuery,
  GetTasksListQuery,
  GetFolderColumnStatsQuery,
  GetTaskColumnStatsQuery,
  foldersApi,
  SearchFoldersApiArg,
  GetTasksListQueryVariables,
} from '@shared/api/generated'
import PubSub from '@shared/util/pubsub'
import { parseAttrib, parseJSONField } from './parseJSONField'
import {
  omitRowAttribNames,
  toLoadedAttribNames,
  type LoadedAttribNames,
} from '@shared/containers/ProjectTreeTable/utils/attribNames'
import {
  createRealtimeBatcher,
  getSupportedEntityPatch,
  REALTIME_REST_CALL_LIMIT,
  REALTIME_TASK_SUPPORTED_VALUE_FIELDS,
  RealtimeBatchProcessor,
  subscribeToThumbnailUpdates,
  SupportedTaskField,
  ThumbnailUpdateMessage,
  waitForRealtimeJitter,
} from '@shared/util'
import type { EditorTaskNode } from '@shared/containers/ProjectTreeTable/types/table'
import type { FieldStats } from '../columnStats'
import { normalizeFieldStats, mergeFieldStats, hasNewTargetFields } from '../columnStats'
import { DefinitionsFromApi, OverrideResultType, TagTypesFromApi } from '@reduxjs/toolkit/query'
import { normalizeQueryError } from '@shared/api/base/queryError'
import { getCachedGroupItems } from '../actions/getCachedGroupItems'

const CACHE_TIME = 10 // seconds

const transformFilteredEntitiesByParent = (
  response: GetTasksByParentQuery,
  // the names the tasks' attributes were loaded with (null: all of them)
  attribNames?: LoadedAttribNames,
): EditorTaskNode[] => {
  if (!response.project) {
    return []
  }

  const tasks: EditorTaskNode[] = []
  for (const { node: taskNode } of response.project.tasks.edges) {
    tasks.push({
      ...taskNode,
      folderId: taskNode.folderId || 'root',
      attrib: parseAttrib(taskNode.attrib),
      loadedAttribNames: attribNames ?? null,
      data: parseJSONField(taskNode.data),
      entityId: taskNode.id,
      entityType: 'task',
      links: [],
    })
  }

  return tasks
}

const getOverviewTaskTags = (
  result: EditorTaskNode[] | undefined = [],
  projectName: string,
  parentIds?: string | string[],
) => {
  const taskTags = result?.map((task) => ({ type: 'overviewTask', id: task.id })) || []

  const parentTags = parentIds
    ? (Array.isArray(parentIds) ? parentIds : [parentIds]).map((id) => ({
        type: 'overviewTask',
        id,
      }))
    : []

  return [
    ...taskTags,
    ...parentTags,
    { type: 'overviewTask', id: projectName },
    { type: 'overviewTask', id: 'LIST' },
  ]
}

export type GetTasksListResult = {
  pageInfo: GetTasksListQuery['project']['tasks']['pageInfo']
  tasks: EditorTaskNode[]
}
export type GetTasksByParentResult = {
  pageInfo: GetTasksByParentQuery['project']['tasks']['pageInfo']
  tasks: EditorTaskNode[]
}

export type GetTasksListArgs = {
  projectName: string
  filter?: string
  folderFilter?: string
  search?: string
  folderIds?: string[]
  taskIds?: string[]
  desc?: boolean
  sortBy?: string | string[]
  showComments?: boolean
  includeFolderChildren?: boolean
  attribNames?: string[] // the tasks' attributes to load, all of them when not set
}

export type GetGroupedTasksListResult = {
  tasks: EditorTaskNode[]
}

export type GetGroupedTasksListArgs = {
  projectName: string
  groups: { filter: string; count: number; value: string }[]
  search?: string
  folderFilter?: string
  folderIds?: string[]
  desc?: boolean
  sortBy?: string | string[]
  groupCount?: number // optional override for all groups
  showComments?: boolean
  attribNames?: string[] // the tasks' attributes to load, all of them when not set
}

// Define the page param type for infinite query
type TasksListPageParam = {
  cursor: string
  desc?: boolean
}

type Definitions = DefinitionsFromApi<typeof gqlApi>
type TagTypes = TagTypesFromApi<typeof gqlApi>
type UpdatedDefinitions = Omit<Definitions, 'GetFilteredEntities'> & {
  GetTasksByParent: OverrideResultType<Definitions['GetTasksByParent'], GetTasksByParentResult>
  GetTasksList: OverrideResultType<Definitions['GetTasksList'], GetTasksListResult>
  GetFolderColumnStats: OverrideResultType<Definitions['GetFolderColumnStats'], FieldStats[]>
  GetTaskColumnStats: OverrideResultType<Definitions['GetTaskColumnStats'], FieldStats[]>
}

// GRAPHQL API
const enhancedApi = gqlApi.enhanceEndpoints<TagTypes, UpdatedDefinitions>({
  endpoints: {
    // This gets tasks for all parent folders provided
    // But in this case it will only ever receive one parent folder from the getOverviewTasksByFolders query
    // It is only used by getOverviewTasksByFolders in this file
    GetTasksByParent: {
      transformResponse: (res: GetTasksByParentQuery, _meta, arg) => ({
        pageInfo: res?.project?.tasks?.pageInfo ?? { hasNextPage: false, endCursor: null },
        tasks: transformFilteredEntitiesByParent(res, toLoadedAttribNames(arg.taskAttribNames)),
      }),
      providesTags: (result, _e, { parentIds, projectName }) =>
        getOverviewTaskTags(result?.tasks || [], projectName, parentIds),
      keepUnusedDataFor: CACHE_TIME,
    },
    GetTasksList: {
      transformResponse: (result: GetTasksListQuery, _meta, arg) => ({
        tasks: transformFilteredEntitiesByParent(result, toLoadedAttribNames(arg.taskAttribNames)),
        pageInfo: result.project.tasks.pageInfo,
      }),
      providesTags: (result, _e, { projectName }) =>
        getOverviewTaskTags(result?.tasks || [], projectName),
      keepUnusedDataFor: CACHE_TIME,
    },
    // footer stats: `targets` excluded from cache key + responses merged,
    // so column toggles reuse cache and only added targets refetch
    GetFolderColumnStats: {
      transformResponse: (res: GetFolderColumnStatsQuery) =>
        normalizeFieldStats(res?.project?.folders?.fieldStats ?? []),
      serializeQueryArgs: ({ queryArgs: { targets: _t, ...rest } }) => rest,
      merge: (cache, incoming) => mergeFieldStats(incoming, cache),
      forceRefetch: ({ currentArg, previousArg }) => hasNewTargetFields(currentArg, previousArg),
      providesTags: (_r, _e, { projectName }) => [{ type: 'folderColumnStats', id: projectName }],
      keepUnusedDataFor: CACHE_TIME,
    },
    GetTaskColumnStats: {
      transformResponse: (res: GetTaskColumnStatsQuery) =>
        normalizeFieldStats(res?.project?.tasks?.fieldStats ?? []),
      serializeQueryArgs: ({ queryArgs: { targets: _t, ...rest } }) => rest,
      merge: (cache, incoming) => mergeFieldStats(incoming, cache),
      forceRefetch: ({ currentArg, previousArg }) => hasNewTargetFields(currentArg, previousArg),
      providesTags: (_r, _e, { projectName }) => [{ type: 'taskColumnStats', id: projectName }],
      keepUnusedDataFor: CACHE_TIME,
    },
  },
})

// REST FOLDERS API
const foldersApiEnhanced = foldersApi.enhanceEndpoints({
  endpoints: {
    searchFolders: {},
  },
})

export const TASKS_INFINITE_QUERY_COUNT = 100 // Number of items to fetch per page

const injectedApi = enhancedApi.injectEndpoints({
  endpoints: (build) => ({
    // Each project has one cache for all the tasks of the expanded folders
    // Changing the expanded folders will trigger a refetch but not a new cache
    // Each expanded folder has it's own query that is looped over here
    // When new folders are expanded, the new tasks are fetched and we use the cache for the rest
    // This also solves the pagination issue of getting all tasks in one query, splitting it up in multiple queries to avoid pagination limits
    getOverviewTasksByFolders: build.query<
      EditorTaskNode[],
      {
        projectName: string
        parentIds: string[]
        filter?: string
        folderFilter?: string
        search?: string
        showComments?: boolean
        attribNames?: string[] // the tasks' attributes to load, all of them when not set
      }
    >({
      async queryFn(
        { projectName, parentIds, filter, folderFilter, search, showComments, attribNames },
        { dispatch, getState, forced },
      ) {
        try {
          const state = getState()
          const cacheArgs = { projectName, filter, folderFilter, search, showComments }

          // Select current flat cache state
          const currentCache = (injectedApi.endpoints as any).getOverviewTasksByFolders.select(
            cacheArgs,
          )(state)
          const cacheData: EditorTaskNode[] = currentCache?.data || []

          // 1. Generate a stable cache key matching RTK Query's serialization
          const cacheKey = getCacheKey(projectName, filter, folderFilter, search, showComments)

          // 2. Fetch our registry specific to THIS combination of search/filters
          const alreadyQueriedFolders = getQueriedFolders(cacheKey)

          // 3. Diffing: Only request folders that haven't hit the network under these specific filters
          // If forced, we ignore the registry and fetch all folders again, like a refresh
          const newFolderIds = forced
            ? parentIds
            : parentIds.filter((id) => !alreadyQueriedFolders.has(id))

          // Short-circuit if all expanded folders have been evaluated for this filter setup
          if (newFolderIds.length === 0) {
            return { data: cacheData }
          }

          const allNewTasks: EditorTaskNode[] = []
          const BATCH_SIZE = 100
          const TASK_PER_FOLDER = 20
          const MAX_PAGES_PER_BATCH = 10
          const MAX_FOLDERS = 1000
          const TASKS_PER_PAGE = BATCH_SIZE * TASK_PER_FOLDER

          if (newFolderIds.length > MAX_FOLDERS) {
            throw new Error(
              `Exceeded maximum folders count limit ${MAX_FOLDERS} (${newFolderIds.length}). Please reduce the number of expanded folders.`,
            )
          }

          // 5. Batch folder IDs into groups and process them sequentially
          for (let i = 0; i < newFolderIds.length; i += BATCH_SIZE) {
            const batchFolderIds = newFolderIds.slice(i, i + BATCH_SIZE)

            let hasNextPage = true
            let cursor: string | undefined = undefined
            let pageCount = 0

            while (hasNextPage && pageCount < MAX_PAGES_PER_BATCH) {
              pageCount++

              if (pageCount === MAX_PAGES_PER_BATCH) {
                throw new Error(
                  `Exceeded maximum tasks count limit ${MAX_PAGES_PER_BATCH * TASKS_PER_PAGE}.`,
                )
              }

              const result = await dispatch(
                enhancedApi.endpoints.GetTasksByParent.initiate(
                  {
                    projectName,
                    parentIds: batchFolderIds,
                    filter,
                    folderFilter,
                    search,
                    showComments: !!showComments,
                    taskAttribNames: attribNames,
                    first: TASKS_PER_PAGE,
                    after: cursor,
                  },
                  { forceRefetch: true },
                ),
              )

              if (result.error) throw result.error
              const data = result.data as GetTasksByParentResult

              const fetchedTasks = data?.tasks || []
              allNewTasks.push(...fetchedTasks)

              const pageInfo = data?.pageInfo
              hasNextPage = pageInfo?.hasNextPage || false
              cursor = pageInfo?.endCursor || undefined
            }
          }

          // 4. Only mark folders as queried if the network loops complete successfully
          markFoldersAsQueried(cacheKey, newFolderIds)

          // read the cache again: its tasks may have been patched (e.g. an edit) while fetching
          const latestCache = (injectedApi.endpoints as any).getOverviewTasksByFolders.select(
            cacheArgs,
          )(getState())
          const latestTasks: EditorTaskNode[] = latestCache?.data || cacheData

          // 5. Append new tasks to the existing flat array cache with task ID deduplication
          const finalTasks = [...latestTasks, ...allNewTasks]
          const uniqueTasksMap = new Map(finalTasks.map((task) => [task.id, task]))

          return {
            data: Array.from(uniqueTasksMap.values()),
          }
        } catch (e: any) {
          console.error(e)
          return { error: normalizeQueryError(e) }
        }
      },
      // keep one cache per project; the folders already loaded fill in a new column
      // (useAttribBackfill) instead of loading their tasks again
      serializeQueryArgs: ({ queryArgs: { parentIds, ...rest } }) => omitRowAttribNames(rest),
      // Refetch when the page arg changes
      forceRefetch({ currentArg, previousArg }) {
        return JSON.stringify(currentArg) !== JSON.stringify(previousArg)
      },
      providesTags: (result, _e, { parentIds, projectName }) =>
        getOverviewTaskTags(result, projectName, parentIds),
      async onCacheEntryAdded(
        { projectName, parentIds, filter, folderFilter, search, showComments },
        { cacheDataLoaded, cacheEntryRemoved, updateCachedData, dispatch, getCacheEntry },
      ) {
        let token: any
        const batchProcessMessages: RealtimeBatchProcessor<any> = async (messages, isActive) => {
          const queriedFolders = getQueriedFolders(
            getCacheKey(projectName, filter, folderFilter, search, showComments),
          )
          const cachedTaskIds = new Set(
            (getCacheEntry().data as EditorTaskNode[] | undefined)?.map((task) => task.id) || [],
          )
          const batchIds = new Set<string>()
          const patches: {
            taskId: string
            field: SupportedTaskField
            value: string | string[]
          }[] = []

          messages
            .filter((message) => message.project === projectName)
            .filter((message) => queriedFolders.has(message.summary?.parentId))
            .forEach((message) => {
              const taskId = message.summary?.entityId
              if (!taskId || !cachedTaskIds.has(taskId)) return

              const field = message.topic?.split('.')[2]?.replace('_changed', '')
              const patch = getSupportedEntityPatch(
                field,
                message.summary,
                REALTIME_TASK_SUPPORTED_VALUE_FIELDS,
              )
              if (patch)
                patches.push({
                  taskId,
                  field: patch.field as SupportedTaskField,
                  value: patch.value,
                })
              else batchIds.add(taskId)
            })

          if (patches.length) {
            updateCachedData((draft: EditorTaskNode[]) => {
              patches.forEach(({ taskId, field, value }) => {
                const task = draft.find((item) => item.id === taskId)
                if (!task) return
                Object.assign(task, { [field === 'type' ? 'taskType' : field]: value })
              })
            })
          }

          const idsToFetch = Array.from(batchIds)
          if (!idsToFetch.length || idsToFetch.length > REALTIME_REST_CALL_LIMIT) return

          try {
            await waitForRealtimeJitter()
            const res = await dispatch(
              enhancedApi.endpoints.GetTasksList.initiate(
                {
                  projectName,
                  taskIds: idsToFetch,
                  showComments: !!showComments,
                } as any,
                { forceRefetch: true },
              ),
            ).unwrap()
            const returned = res.tasks || []
            if (!isActive()) return
            const returnedMap = new Map(returned.map((t: EditorTaskNode) => [t.id, t]))

            updateCachedData((draft: EditorTaskNode[]) => {
              // update or add
              for (const task of returned) {
                const idx = draft.findIndex((t) => t.id === task.id)
                if (idx > -1) draft[idx] = task
                else draft.push(task)
              }
              // remove missing
              for (const id of idsToFetch) {
                if (!returnedMap.has(id)) {
                  const idx = draft.findIndex((t) => t.id === id)
                  if (idx > -1) draft.splice(idx, 1)
                }
              }
            })
          } catch (err) {
            console.error('Realtime overview batch update failed', err)
          }
        }
        const batcher = createRealtimeBatcher(
          batchProcessMessages,
          (message: any) =>
            `${message.project ?? projectName}:${message.summary?.entityId}:${message.topic}`,
        )
        let unsubscribeThumbnails: (() => void) | undefined
        try {
          await cacheDataLoaded

          unsubscribeThumbnails = subscribeToThumbnailUpdates(
            (messages: ThumbnailUpdateMessage[]) => {
              updateCachedData((draft: EditorTaskNode[]) => {
                messages.forEach((message) => {
                  if (message.summary.entityType === 'task' && message.summary.thumbnailHash) {
                    const idx = draft.findIndex((t) => t.id === message.summary.entityId)
                    if (idx > -1) {
                      draft[idx].thumbnailHash = message.summary.thumbnailHash
                    }
                  }
                })
              })
            },
            ['task'],
          )

          const handlePubSub = (_topic: string, message: any) => {
            const taskId = message?.summary?.entityId
            const parentId = message?.summary?.parentId
            if (!taskId || !parentId) return
            batcher.add({ ...message, topic: _topic })
          }

          // Subscribe to task entity updates
          // NOTE: backend emits topics like 'entity.task.assignees_changed'.
          // Assuming PubSub supports prefix matching when subscribing without the suffix.
          token = PubSub.subscribe('entity.task', handlePubSub)
        } catch (e) {
          // cache entry removed before loaded - ignore
        }

        await cacheEntryRemoved
        batcher.clear()

        // Evict tracking map memory entry completely when this RTK Query cache entry expires
        const deadCacheKey = getCacheKey(projectName, filter, folderFilter, search, showComments)
        delete queriedFoldersRegistry[deadCacheKey]

        if (token) PubSub.unsubscribe(token)
        if (unsubscribeThumbnails) unsubscribeThumbnails()
      },
      keepUnusedDataFor: CACHE_TIME,
    }),
    // searchFolders is a post so it's a bit annoying to consume
    // we wrap it in a queryFn to make it easier to consume as a query hook
    getSearchFolders: build.query<string[], SearchFoldersApiArg>({
      async queryFn({ projectName, folderSearchRequest }, { dispatch }) {
        try {
          const result = await dispatch(
            foldersApiEnhanced.endpoints.searchFolders.initiate({
              projectName,
              folderSearchRequest,
            }),
          )

          if (result.error) return { error: normalizeQueryError(result.error) }

          const data = result.data?.folderIds || []

          return { data }
        } catch (e: any) {
          console.error(e)
          return { error: normalizeQueryError(e) }
        }
      },
      providesTags: (_r, _e, { projectName }) => [{ type: 'tasksFolder', id: projectName }],
      keepUnusedDataFor: CACHE_TIME,
    }),
    // Add new infinite query endpoint for tasks list
    getTasksListInfinite: build.infiniteQuery<
      GetTasksListResult,
      GetTasksListArgs,
      TasksListPageParam
    >({
      infiniteQueryOptions: {
        initialPageParam: { cursor: '', desc: false },
        // Calculate the next page param based on current page response and params
        getNextPageParam: (lastPage, _allPages, lastPageParam, _allPageParams) => {
          // Use the endCursor from the query as the next page param
          const pageInfo = lastPage.pageInfo
          const desc = lastPageParam.desc
          const hasNextPage = desc ? pageInfo.hasPreviousPage : pageInfo.hasNextPage

          if (!hasNextPage || !pageInfo.endCursor) return undefined

          return {
            cursor: pageInfo.endCursor,
            desc: lastPageParam.desc,
          }
        },
      },
      queryFn: async ({ queryArg, pageParam }, api) => {
        try {
          const {
            projectName,
            filter,
            folderFilter,
            search,
            folderIds,
            taskIds,
            sortBy,
            desc,
            showComments,
            includeFolderChildren,
            attribNames,
          } = queryArg
          const { cursor } = pageParam

          // Build the query parameters for GetTasksList
          const queryParams: any = {
            projectName,
            filter,
            folderFilter,
            search,
            folderIds,
            taskIds,
            showComments: !!showComments,
            taskAttribNames: attribNames,
            includeFolderChildren: includeFolderChildren !== false, // default to true
          }

          // Add cursor-based pagination
          if (sortBy) {
            queryParams.sortBy = sortBy
            if (desc) {
              queryParams.before = cursor || undefined
              queryParams.last = TASKS_INFINITE_QUERY_COUNT
            } else {
              queryParams.after = cursor || undefined
              queryParams.first = TASKS_INFINITE_QUERY_COUNT
            }
          } else {
            queryParams.after = cursor || undefined
            queryParams.first = TASKS_INFINITE_QUERY_COUNT
          }

          // Call the existing GetTasksList endpoint
          const result = await api.dispatch(
            enhancedApi.endpoints.GetTasksList.initiate(queryParams, { forceRefetch: true }),
          )

          if (result.error) throw result.error
          const fallback = {
            tasks: [],
            pageInfo: {
              hasNextPage: false,
              endCursor: null,
              startCursor: null,
              hasPreviousPage: false,
            },
          }

          // Return the tasks directly as required by the infinite query format
          return {
            data: result.data || fallback,
          }
        } catch (error: any) {
          console.error('ERROR [getOverview]:', error, error.data?.detail)
          return { error: normalizeQueryError(error) }
        }
      },
      // the loaded pages fill in a new column (useAttribBackfill) instead of loading again
      serializeQueryArgs: ({ queryArgs }) => omitRowAttribNames(queryArgs),
      providesTags: (result, _e, { projectName }) =>
        getOverviewTaskTags(result?.pages.flatMap((p) => p.tasks) || [], projectName),
      async onCacheEntryAdded(
        arg,
        { cacheDataLoaded, cacheEntryRemoved, updateCachedData, dispatch, getCacheEntry },
      ) {
        let token: any
        const batchProcessMessages: RealtimeBatchProcessor<any> = async (messages, isActive) => {
          const cachedTaskIds = new Set(
            (getCacheEntry().data?.pages || []).flatMap((page) =>
              page.tasks.map((task: EditorTaskNode) => task.id),
            ),
          )
          const batchIds = new Set<string>()
          const patches: {
            taskId: string
            field: SupportedTaskField
            value: string | string[]
          }[] = []

          messages
            .filter((message) => message.project === arg.projectName)
            .forEach((message) => {
              const taskId = message.summary?.entityId
              if (!taskId || !cachedTaskIds.has(taskId)) return

              const field = message.topic?.split('.')[2]?.replace('_changed', '')
              const patch = getSupportedEntityPatch(
                field,
                message.summary,
                REALTIME_TASK_SUPPORTED_VALUE_FIELDS,
              )
              if (patch)
                patches.push({
                  taskId,
                  field: patch.field as SupportedTaskField,
                  value: patch.value,
                })
              else batchIds.add(taskId)
            })

          if (patches.length) {
            updateCachedData((draft: { pages: GetTasksListResult[]; pageParams: any[] }) => {
              patches.forEach(({ taskId, field, value }) => {
                for (const page of draft.pages) {
                  const task = page.tasks.find((item) => item.id === taskId)
                  if (!task) continue
                  Object.assign(task, { [field === 'type' ? 'taskType' : field]: value })
                  break
                }
              })
            })
          }

          const idsToFetch = Array.from(batchIds)
          if (!idsToFetch.length || idsToFetch.length > REALTIME_REST_CALL_LIMIT) return

          try {
            await waitForRealtimeJitter()
            const res = await dispatch(
              enhancedApi.endpoints.GetTasksList.initiate(
                {
                  projectName: arg.projectName,
                  taskIds: idsToFetch,
                  folderIds: arg.folderIds,
                  showComments: !!arg.showComments,
                } as any,
                { forceRefetch: true },
              ),
            ).unwrap()

            const returned = res.tasks || []
            if (!isActive()) return
            const returnedMap = new Map(returned.map((t: EditorTaskNode) => [t.id, t]))

            updateCachedData((draft: { pages: GetTasksListResult[]; pageParams: any[] }) => {
              // update/insert
              for (const task of returned) {
                let located = false
                for (const page of draft.pages) {
                  const idx = page.tasks.findIndex((t) => t.id === task.id)
                  if (idx !== -1) {
                    page.tasks[idx] = task
                    located = true
                    break
                  }
                }
                if (!located) {
                  if (draft.pages.length) draft.pages[0].tasks.unshift(task)
                  else
                    draft.pages.push({
                      tasks: [task],
                      pageInfo: {
                        startCursor: null,
                        endCursor: null,
                        hasNextPage: false,
                        hasPreviousPage: false,
                      },
                    })
                }
              }
              // remove any requested but missing tasks
              for (const id of idsToFetch) {
                if (returnedMap.has(id)) continue
                for (const page of draft.pages) {
                  const idx = page.tasks.findIndex((t) => t.id === id)
                  if (idx !== -1) {
                    page.tasks.splice(idx, 1)
                    break
                  }
                }
              }
            })
          } catch (err) {
            console.error('Realtime infinite tasks batch update failed', err)
          }
        }
        const batcher = createRealtimeBatcher(
          batchProcessMessages,
          (message: any) => `${message.project}:${message.summary?.entityId}:${message.topic}`,
        )
        let unsubscribeThumbnails: (() => void) | undefined
        try {
          await cacheDataLoaded

          unsubscribeThumbnails = subscribeToThumbnailUpdates(
            (messages: ThumbnailUpdateMessage[]) => {
              updateCachedData((draft: { pages: GetTasksListResult[]; pageParams: any[] }) => {
                messages.forEach((message) => {
                  if (message.summary.entityType === 'task' && message.summary.thumbnailHash) {
                    for (const page of draft.pages) {
                      const idx = page.tasks.findIndex((t) => t.id === message.summary.entityId)
                      if (idx > -1) {
                        page.tasks[idx].thumbnailHash = message.summary.thumbnailHash
                        break
                      }
                    }
                  }
                })
              })
            },
            ['task'],
          )

          const handlePubSub = (_topic: string, message: any) => {
            const taskId = message?.summary?.entityId
            if (!taskId) return
            batcher.add({ ...message, topic: _topic })
          }

          token = PubSub.subscribe('entity.task', handlePubSub)
        } catch (_) {
          // ignore
        }
        await cacheEntryRemoved
        batcher.clear()
        if (token) PubSub.unsubscribe(token)
        if (unsubscribeThumbnails) unsubscribeThumbnails()
      },
      keepUnusedDataFor: CACHE_TIME,
    }),
    getGroupedTasksList: build.query<GetGroupedTasksListResult, GetGroupedTasksListArgs>({
      queryFn: async (args, api) => {
        const {
          projectName,
          groups,
          search,
          folderFilter,
          folderIds,
          desc,
          sortBy,
          groupCount,
          showComments,
          attribNames,
        } = args
        try {
          let promises = []
          // a refresh reloads every group, otherwise only the new or grown ones
          const cachedGroups = api.forced
            ? new Map<string, EditorTaskNode[]>()
            : getCachedGroupItems<EditorTaskNode>(
                api.getState(),
                'getGroupedTasksList',
                args,
                (data) => data?.tasks,
              )
          // Folder-level filter keys that must go in folderFilter, not task filter
          const folderFilterKeys = new Set(['folderType'])

          for (const group of groups) {
            if (cachedGroups.has(group.value)) continue
            // Determine count for this group - use argument override, else group count, else default
            const count = groupCount || group.count || 500

            // Separate folder-level conditions from task-level conditions in the group filter
            let taskFilter: string | undefined = group.filter
            let mergedFolderFilter = folderFilter
            if (group.filter) {
              try {
                const parsed = JSON.parse(group.filter)
                const conditions = parsed.conditions || []
                const taskConditions = conditions.filter((c: any) => !folderFilterKeys.has(c.key))
                const folderConditions = conditions.filter((c: any) => folderFilterKeys.has(c.key))

                if (folderConditions.length > 0) {
                  taskFilter = taskConditions.length
                    ? JSON.stringify({ ...parsed, conditions: taskConditions })
                    : undefined
                  // Merge folder conditions with existing folderFilter, preserving metadata
                  const existingFolderFilter = folderFilter ? JSON.parse(folderFilter) : null
                  const existingConditions =
                    existingFolderFilter && Array.isArray(existingFolderFilter.conditions)
                      ? existingFolderFilter.conditions
                      : []
                  const allFolderConditions = [...existingConditions, ...folderConditions]
                  mergedFolderFilter = JSON.stringify(
                    existingFolderFilter
                      ? { ...existingFolderFilter, conditions: allFolderConditions }
                      : { conditions: allFolderConditions },
                  )
                }
              } catch {
                // If parsing fails, use the original filter as-is
              }
            }

            const queryParams: GetTasksListQueryVariables = {
              projectName,
              filter: taskFilter,
              folderFilter: mergedFolderFilter,
              search,
              folderIds,
              sortBy: sortBy,
              showComments: !!showComments,
              taskAttribNames: attribNames,
              // @ts-expect-error - we know group does not exist on query variables but we need it for later
              group: group.value,
            }
            if (desc) {
              queryParams.last = count
            } else {
              queryParams.first = count
            }

            const promise = api.dispatch(
              enhancedApi.endpoints.GetTasksList.initiate(queryParams, { forceRefetch: true }),
            )
            promises.push(promise)
          }

          const result = await Promise.all(promises)
          promises.forEach((promise) => promise.unsubscribe())
          const fetchedGroups = new Map<string, EditorTaskNode[]>()
          for (const res of result) {
            if (res.error) throw res.error
            // get group value
            // @ts-expect-error - we know group does exist on res.originalArgs from line 319
            const groupValue = res.originalArgs?.group as string

            const hasNextPage =
              res.data?.pageInfo?.hasNextPage || res.data?.pageInfo?.hasPreviousPage || false
            const groupTasks =
              res.data?.tasks.map((task, i, a) => ({
                ...task,
                groups: [
                  {
                    value: groupValue,
                    hasNextPage: i === a.length - 1 && hasNextPage ? groupValue : undefined, // Only add hasNextPage to the last task in the group
                  },
                ],
              })) || []

            fetchedGroups.set(groupValue, groupTasks)
          }

          // read the cache again: reused groups may have been patched while fetching
          const latestGroups = cachedGroups.size
            ? getCachedGroupItems<EditorTaskNode>(
                api.getState(),
                'getGroupedTasksList',
                args,
                (data) => data?.tasks,
              )
            : cachedGroups
          const tasks = groups.flatMap(
            ({ value }) =>
              fetchedGroups.get(value) ?? latestGroups.get(value) ?? cachedGroups.get(value) ?? [],
          )

          // Return the tasks directly as required by the query format
          return {
            data: {
              tasks,
            },
          }
        } catch (error: any) {
          console.error('ERROR [getGroupedTasksList]:', error, error.data?.detail)
          return { error: normalizeQueryError(error) }
        }
      },
      // the loaded groups fill in a new column (useAttribBackfill) instead of loading again
      serializeQueryArgs: ({ queryArgs }) => omitRowAttribNames(queryArgs),
      providesTags: (result, _e, { projectName }) =>
        getOverviewTaskTags(result?.tasks, projectName),
      keepUnusedDataFor: CACHE_TIME,
    }),
  }),
})

export const {
  useGetOverviewTasksByFoldersQuery,
  useGetSearchFoldersQuery,
  useGetTasksListQuery,
  useGetTasksListInfiniteInfiniteQuery,
  useLazyGetTasksByParentQuery,
  useGetGroupedTasksListQuery,
  useGetFolderColumnStatsQuery,
  useGetTaskColumnStatsQuery,
} = injectedApi
export default injectedApi
