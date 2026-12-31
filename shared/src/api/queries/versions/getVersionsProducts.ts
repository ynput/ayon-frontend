// QUERIES FOR THE VERSIONS PAGE, FETCHING AND UPDATING DATA
// Uses a separate graphqlVersionsApi for increased IDE speed

// There are 4 main fetch requests:

// Versions Only:
// 1. GetVersions - fetches all versions in the project for given filtering and with pagination

// Products and Versions (stacked):
// 2. GetProducts - fetches all products in the project based on product and version filtering
// 3. GetVersionsByProducts - when a product is expanded, fetches all versions for the products that are expanded. Uses getVersionsByProductId for each parent id. (uses queryFn)
// 4. GetVersionsByProductId - get all versions for a specific product. Used by getVersionsByProducts only.

// VersionFragment is used in all version queries to ensure consistent data structure

import {
  DefinitionsFromApi,
  InfiniteData,
  OverrideResultType,
  TagTypesFromApi,
} from '@reduxjs/toolkit/query'
import {
  GetProductsQuery,
  GetProductsQueryVariables,
  GetProductsColumnStatsQuery,
  GetVersionsByProductIdQueryVariables,
  GetVersionsColumnStatsQuery,
  GetVersionsQuery,
  GetVersionsQueryVariables,
  gqlApi,
  PageInfo,
  VpFolderFragment,
} from '@shared/api/generated'
import {
  parseGQLErrorMessage,
  provideTagsForProductsInfinite,
  provideTagsForProductsResult,
  provideTagsForVersionsInfinite,
  provideTagsForVersionsResult,
  transformProductsResponse,
  transformVersionsResponse,
} from './getVersionsProductsUtils'
import { normalizeQueryError } from '@shared/api/base/queryError'
import { getCachedGroupItems } from '../actions/getCachedGroupItems'
import { parseAttrib } from '../overview/parseJSONField'
import {
  omitRowAttribNames,
  type LoadedAttribNames,
} from '@shared/containers/ProjectTreeTable/utils/attribNames'
import {
  getSupportedEntityPatch,
  createRealtimeBatcher,
  REALTIME_REST_CALL_LIMIT,
  RealtimeBatchProcessor,
  waitForRealtimeJitter,
} from '@shared/util'
import PubSub from '@shared/util/pubsub'
import { getPrimarySortKey } from '@shared/util/sortingHelpers'
import { subscribeToThumbnailUpdates, ThumbnailUpdateMessage } from '@shared/util'
import type { FieldStats } from '../columnStats'
import { normalizeFieldStats, mergeFieldStats, hasNewTargetFields } from '../columnStats'

const CACHE_TIME = 10 // seconds

// SHARED CACHE UPDATE HELPERS
// These helpers are used by PubSub handlers to update cached data in real-time

/**
 * Finds the correct insertion index for a new item in a sorted array
 * Used when adding new items to maintain sort order
 */
function findSortedInsertIndex<T>(items: T[], newItem: T, sortBy: keyof T, desc: boolean): number {
  for (let i = 0; i < items.length; i++) {
    const newValue = newItem[sortBy]
    const currentValue = items[i][sortBy]
    const shouldInsert = desc ? newValue > currentValue : newValue < currentValue

    if (shouldInsert) {
      return i
    }
  }
  return items.length
}

/**
 * Updates a paginated cache (draft.pages[].items[]) with a new/updated/deleted item
 * Handles: update existing, delete if not in response, add at sorted position
 *
 * @param pages - Array of page objects containing items arrays
 * @param entityId - ID of the entity to update/delete/add
 * @param updatedItem - The updated item, or undefined if deleted
 * @param itemsKey - Key to access items array in each page ('versions' or 'products')
 * @param sortBy - Property to sort by when inserting new items
 * @param desc - Sort direction (true = descending)
 */
function updatePagedCache<T extends { id: string }>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pages: any[],
  entityId: string,
  updatedItem: T | undefined,
  itemsKey: string,
  sortBy: keyof T,
  desc: boolean,
): void {
  // Search for existing item in all pages
  for (const page of pages) {
    const items = page[itemsKey] as T[]
    const index = items.findIndex((item) => item.id === entityId)

    if (index !== -1) {
      if (updatedItem) {
        // Update existing item
        items[index] = updatedItem
      } else {
        // Item no longer exists or doesn't match filters - remove it
        items.splice(index, 1)
      }
      return
    }
  }

  // Item not found in cache - add at correct sorted position in first page
  if (updatedItem && pages.length > 0) {
    const items = pages[0][itemsKey] as T[]
    const insertIndex = findSortedInsertIndex(items, updatedItem, sortBy, desc)
    items.splice(insertIndex, 0, updatedItem)
  }
}

/**
 * Updates a flat cache (draft.items[]) with a new/updated/deleted item
 * Handles: update existing, delete if not in response, add new
 */
function updateFlatCache<T extends { id: string }>(
  items: T[],
  entityId: string,
  updatedItem: T | undefined,
): { index: number; action: 'updated' | 'deleted' | 'added' | 'none' } {
  const index = items.findIndex((item) => item.id === entityId)

  if (index !== -1) {
    if (updatedItem) {
      items[index] = updatedItem
      return { index, action: 'updated' }
    } else {
      items.splice(index, 1)
      return { index, action: 'deleted' }
    }
  } else if (updatedItem) {
    items.push(updatedItem)
    return { index: items.length - 1, action: 'added' }
  }

  return { index: -1, action: 'none' }
}

// Query result types
export type FolderAttribNode = VpFolderFragment & {
  attrib: Record<string, any> // parsed from the attrib JSON field
}
export type VersionNodeRAW = GetVersionsQuery['project']['versions']['edges'][0]['node']
type VersionTaskNode = NonNullable<VersionNodeRAW['task']> & {
  attrib: Record<string, any> // parsed from the attrib JSON field
  ownAttrib: string[]
}
export type VersionNode = Omit<VersionNodeRAW, 'task'> & {
  task: VersionTaskNode | null
  attrib: Record<string, any> // parsed from the attrib JSON field
  loadedAttribNames?: LoadedAttribNames // the names attrib was loaded with
  product: VersionNodeRAW['product'] & {
    attrib: Record<string, any> // parsed from the attrib JSON field
    folder: FolderAttribNode // folder with parsed attribs
  }
  groups?: { value?: string; hasNextPage?: string }[] // grouping metadata
}
export type ProductNodeRAW = GetProductsQuery['project']['products']['edges'][0]['node']
export type ProductNode = Omit<ProductNodeRAW, 'versions'> & {
  attrib: Record<string, any> // parsed from the attrib JSON field
  loadedAttribNames?: LoadedAttribNames // the names attrib was loaded with
  featuredVersion?: VersionNode | null // added separately
  folder: FolderAttribNode // folder with parsed attribs
  versions: {
    id: string
    name: string
    version: number
    heroVersionId?: string | null
  }[] // versions with isHero flag
}

export type GetVersionsResult = {
  pageInfo?: PageInfo
  versions: VersionNode[]
  errors?: Array<{ productId: string; error: string }>
}

// for infinite query args
export type GetVersionsArgs = Omit<GetVersionsQueryVariables, 'cursor'> & {
  desc?: boolean // sort direction
}

// for paginated queries in infinite query
type VersionsPageParam = {
  cursor: string
  desc?: boolean
}

export type GetProductsArgs = Omit<GetProductsQueryVariables, 'cursor' | 'versionIds'> & {
  desc?: boolean // sort direction
}

type ProductsPageParam = {
  cursor: string
  desc?: boolean
}

type GetVersionsByProductsArgs = GetVersionsByProductIdQueryVariables & {
  productIds: string[]
  desc?: boolean
}

// the attributes the versions queries load (null or not set: all of them)
const VERSION_ATTRIB_ARGS = [
  'versionAttribNames',
  'taskAttribNames',
  'withTaskAttrib',
  'productParentAttribNames',
  'withProductAttrib',
  'folderAttribNames',
  'withFolderAttrib',
] as const
type VersionAttribArgs = Pick<GetVersionsQueryVariables, (typeof VERSION_ATTRIB_ARGS)[number]>
const pickVersionAttribArgs = (args: VersionAttribArgs): VersionAttribArgs =>
  Object.fromEntries(
    VERSION_ATTRIB_ARGS.filter((key) => args[key] !== undefined).map((key) => [key, args[key]]),
  )

export type GetGroupedVersionsListArgs = VersionAttribArgs & {
  projectName: string
  groups: { filter: string; count?: number | null; value: string }[]
  groupFilterKey?: string
  versionFilter?: string
  productFilter?: string
  taskFilter?: string
  folderFilter?: string
  representationFilter?: string
  folderIds?: string[]
  versionIds?: string[]
  productIds?: string[]
  desc?: boolean
  sortBy?: string | string[]
  featuredOnly?: string[]
  featuredOnlyEntityType?: string
  latestPerFolder?: boolean
  hasReviewables?: boolean
}

export type GetGroupedVersionsListResult = {
  versions: VersionNode[]
}

export type VersionInfiniteResult = InfiniteData<GetVersionsResult, VersionsPageParam> | undefined

export type ProductInfiniteResult = InfiniteData<GetProductsResult, ProductsPageParam> | undefined

export type GetProductsResult = {
  pageInfo: PageInfo
  products: ProductNode[]
}

function replaceVersion(versions: VersionNode[], updatedNode: VersionNode) {
  const index = versions.findIndex((version) => version.id === updatedNode.id)
  if (index !== -1) versions[index] = updatedNode
}

type Definitions = DefinitionsFromApi<typeof gqlApi>
type TagTypes = TagTypesFromApi<typeof gqlApi>
// update the definitions to include the new types
type UpdatedDefinitions = Omit<Definitions, 'GetVersions'> & {
  GetVersions: OverrideResultType<Definitions['GetVersions'], GetVersionsResult>
  GetVersionsByProductId: OverrideResultType<Definitions['GetVersions'], GetVersionsResult>
  GetProducts: OverrideResultType<Definitions['GetProducts'], GetProductsResult>
  GetProductsColumnStats: OverrideResultType<Definitions['GetProductsColumnStats'], FieldStats[]>
  GetVersionsColumnStats: OverrideResultType<Definitions['GetVersionsColumnStats'], FieldStats[]>
}

const enhancedVersionsPageApi = gqlApi.enhanceEndpoints<TagTypes, UpdatedDefinitions>({
  endpoints: {
    // used by both stacked and non-stacked views
    GetVersions: {
      transformResponse: transformVersionsResponse,
      providesTags: provideTagsForVersionsResult,
      keepUnusedDataFor: CACHE_TIME,
    },
    // used by getVersionsByProducts only
    GetVersionsByProductId: {
      transformResponse: transformVersionsResponse,
      providesTags: provideTagsForVersionsResult,
      keepUnusedDataFor: CACHE_TIME,
    },
    // used by getProductsInfinite only
    GetProducts: {
      transformResponse: transformProductsResponse,
      providesTags: provideTagsForProductsResult,
      keepUnusedDataFor: CACHE_TIME,
    },
    // footer stats: `targets` excluded from cache key + responses merged,
    // so column toggles reuse cache and only added targets refetch
    GetProductsColumnStats: {
      transformResponse: (res: GetProductsColumnStatsQuery) =>
        normalizeFieldStats(res?.project?.products?.fieldStats ?? []),
      serializeQueryArgs: ({ queryArgs: { targets: _t, ...rest } }) => rest,
      merge: (cache, incoming) => mergeFieldStats(incoming, cache),
      forceRefetch: ({ currentArg, previousArg }) => hasNewTargetFields(currentArg, previousArg),
      providesTags: (_r, _e, { projectName }) => [{ type: 'productColumnStats', id: projectName }],
      keepUnusedDataFor: CACHE_TIME,
    },
    GetVersionsColumnStats: {
      transformResponse: (res: GetVersionsColumnStatsQuery) =>
        normalizeFieldStats(res?.project?.versions?.fieldStats ?? []),
      serializeQueryArgs: ({ queryArgs: { targets: _t, ...rest } }) => rest,
      merge: (cache, incoming) => mergeFieldStats(incoming, cache),
      forceRefetch: ({ currentArg, previousArg }) => hasNewTargetFields(currentArg, previousArg),
      providesTags: (_r, _e, { projectName }) => [{ type: 'versionColumnStats', id: projectName }],
      keepUnusedDataFor: CACHE_TIME,
    },
  },
})

export const VP_INFINITE_QUERY_COUNT = 250 // Number of items to fetch per page
const VERSIONS_BY_PRODUCT_ID_QUERY_COUNT = 1000 // max number of versions to fetch per product id
const MAX_PAGES_PER_PRODUCT = 10 // Hard cutoff to prevent infinite loops

const supportedVersionFields = ['status', 'tags']

/**
 * Reusable handler for websocket version updates to perform efficient batched cache updates
 */
function createVersionUpdateBatcher(
  projectName: string,
  dispatch: any,
  handlers: {
    checkVersionInCache: (entityId: string, parentId?: string) => boolean
    onBatchUpdate: (changes: {
      deleted?: { entityId: string; parentId?: string }[]
      patched?: { entityId: string; field: string; value: any; parentId?: string }[]
      // all the attributes of the versions
      attribPatched?: { entityId: string; parsedAttrib: Record<string, any> }[]
      fullUpdated?: VersionNode[]
    }) => void
    getBaseFilters?: () => any
  },
) {
  const batchProcessMessages: RealtimeBatchProcessor<{
    topic: string
    message: any
  }> = async (updates, isActive) => {
    const deleted: { entityId: string; parentId?: string }[] = []
    const patched: { entityId: string; field: string; value: any; parentId?: string }[] = []
    const attribsToFetch = new Set<string>()
    const fullFetchIds = new Set<string>()

    for (const { topic, message: msg } of updates) {
      const entityId = msg.summary?.entityId
      const parentId = msg.summary?.parentId
      if (!entityId) continue

      // new versions are not streamed in, they show after a sync (#2160)
      if (topic === 'entity.version.deleted') {
        deleted.push({ entityId, parentId })
      } else if (topic.startsWith('entity.version.') && topic.endsWith('_changed')) {
        const versionFound = handlers.checkVersionInCache(entityId, parentId)
        if (!versionFound) continue

        const field = topic.split('.')[2].split('_changed')[0]

        if (field === 'attrib') {
          attribsToFetch.add(entityId)
          continue
        }

        const patch = getSupportedEntityPatch(field, msg.summary, supportedVersionFields)
        if (!patch) {
          fullFetchIds.add(entityId)
          continue
        }

        patched.push({ entityId, field: patch.field, value: patch.value, parentId })
      }
    }

    if (fullFetchIds.size > 0 && fullFetchIds.size <= REALTIME_REST_CALL_LIMIT && dispatch) {
      try {
        await waitForRealtimeJitter()

        const result = await dispatch(
          enhancedVersionsPageApi.endpoints.GetVersions.initiate({
            ...(handlers.getBaseFilters?.() || {}),
            projectName,
            versionIds: Array.from(fullFetchIds),
          }),
        )

        if (!isActive()) return
        if (result.data?.versions) {
          handlers.onBatchUpdate({ fullUpdated: result.data.versions })
        }
      } catch (e) {
        console.error('Failed to fetch full version data batch', e)
      }
    }

    const attribPatched: { entityId: string; parsedAttrib: Record<string, any> }[] = []
    if (attribsToFetch.size > 0 && attribsToFetch.size <= REALTIME_REST_CALL_LIMIT && dispatch) {
      try {
        await waitForRealtimeJitter()

        const versionIds = Array.from(attribsToFetch)
        const result = await dispatch(
          enhancedVersionsPageApi.endpoints.GetVersionsAttribs.initiate(
            { projectName, versionIds },
            { forceRefetch: true },
          ),
        )

        if (!isActive()) return
        if (result.data?.project?.versions?.edges) {
          for (const edge of result.data.project.versions.edges) {
            const node = edge.node
            if (node) {
              attribPatched.push({
                entityId: node.id,
                parsedAttrib: parseAttrib(node.attrib),
              })
            }
          }
        }
      } catch (e) {
        console.error('Failed to fetch patched version attribs', e)
      }
    }

    if (deleted.length > 0 || patched.length > 0 || attribPatched.length > 0) {
      handlers.onBatchUpdate({ deleted, patched, attribPatched })
    }
  }

  const batcher = createRealtimeBatcher(
    batchProcessMessages,
    ({ topic, message }) =>
      `${message.summary?.entityId}:${message.summary?.parentId ?? ''}:${topic}`,
  )

  const handleRealtimeUpdate = (topic: string, message: any) => {
    const project = message.project
    if (project !== projectName) return

    const entityId = message.summary?.entityId
    if (!entityId) return

    batcher.add({ topic, message })
  }

  return {
    handle: handleRealtimeUpdate,
    clear() {
      batcher.clear()
    },
  }
}

const injectedVersionsPageApi = enhancedVersionsPageApi.injectEndpoints({
  endpoints: (build) => ({
    // enhance GetVersions with an infinite query
    getVersionsInfinite: build.infiniteQuery<GetVersionsResult, GetVersionsArgs, VersionsPageParam>(
      {
        infiniteQueryOptions: {
          initialPageParam: { cursor: '', desc: false },
          // Calculate the next page param based on current page response and params
          getNextPageParam: (lastPage, _allPages, lastPageParam, _allPageParams) => {
            // Use the endCursor from the query as the next page param
            const pageInfo = lastPage.pageInfo
            const desc = lastPageParam.desc
            const hasNextPage = desc ? pageInfo?.hasPreviousPage : pageInfo?.hasNextPage

            if (!hasNextPage || !pageInfo?.endCursor) return undefined

            return {
              cursor: pageInfo?.endCursor,
              desc: lastPageParam.desc,
            }
          },
        },
        queryFn: async ({ queryArg, pageParam }, api) => {
          try {
            const { sortBy, desc, folderIds, ...rest } = queryArg
            const { cursor } = pageParam

            // Build the query parameters for GetVersions query
            const queryParams: any = {
              ...rest,
            }

            // Add cursor-based pagination
            if (sortBy) {
              queryParams.sortBy = sortBy
              if (desc) {
                queryParams.before = cursor || undefined
                queryParams.last = VP_INFINITE_QUERY_COUNT
              } else {
                queryParams.after = cursor || undefined
                queryParams.first = VP_INFINITE_QUERY_COUNT
              }
            } else {
              queryParams.after = cursor || undefined
              queryParams.first = VP_INFINITE_QUERY_COUNT
            }

            // if folderIds have a length, add them to the query params
            if (folderIds && folderIds.length) {
              queryParams.folderIds = folderIds
            }

            // Call the existing GetVersions gql query
            const result = await api.dispatch(
              enhancedVersionsPageApi.endpoints.GetVersions.initiate(queryParams, {
                forceRefetch: true,
              }),
            )

            if (result.error) throw result.error
            const fallback = {
              versions: [],
              pageInfo: {
                hasNextPage: false,
                endCursor: null,
                startCursor: null,
                hasPreviousPage: false,
              },
            }

            // Return the versions directly as required by the infinite query format
            return {
              data: result.data || fallback,
            }
          } catch (e: any) {
            console.error('Error in getVersionsInfiniteQuery queryFn:', e)
            return { error: normalizeQueryError(e) }
          }
        },
        // the loaded rows fill in a new column (useAttribBackfill) instead of loading again
        serializeQueryArgs: ({ queryArgs }) => omitRowAttribNames(queryArgs),
        providesTags: provideTagsForVersionsInfinite,
        // Subscribes to version entity changes and updates cache accordingly
        // Handles: update, delete operations
        onCacheEntryAdded: async (
          arg,
          { getCacheEntry, updateCachedData, cacheEntryRemoved, dispatch },
        ) => {
          let unsubscribeThumbnails: (() => void) | undefined

          unsubscribeThumbnails = subscribeToThumbnailUpdates(
            (messages: ThumbnailUpdateMessage[]) => {
              const relevantMessages = messages.filter((m) => m.project === arg.projectName)
              if (!relevantMessages.length) return

              updateCachedData((draft) => {
                relevantMessages.forEach((message) => {
                  if (message.summary.entityType === 'version') {
                    draft.pages.forEach((page) => {
                      const vIndex = page.versions.findIndex(
                        (v) => v.id === message.summary.entityId,
                      )
                      if (vIndex !== -1) {
                        page.versions[vIndex].thumbnailHash = message.summary.thumbnailHash || ''
                      }
                    })
                  }
                })
              })
            },
            ['version'],
          )

          const realtimeBatcher = createVersionUpdateBatcher(arg.projectName, dispatch, {
            getBaseFilters: () => ({
              versionFilter: arg.versionFilter,
              productFilter: arg.productFilter,
              taskFilter: arg.taskFilter,
              folderFilter: arg.folderFilter,
              representationFilter: arg.representationFilter,
              folderIds: arg.folderIds?.length ? arg.folderIds : undefined,
              featuredOnly: arg.featuredOnly,
              featuredOnlyEntityType: arg.featuredOnlyEntityType,
              latestPerFolder: arg.latestPerFolder,
              hasReviewables: arg.hasReviewables,
              sortBy: arg.sortBy,
            }),
            checkVersionInCache: (entityId) => {
              const cacheVersions = getCacheEntry().data
              if (!cacheVersions) return false
              for (const page of cacheVersions.pages || []) {
                if (page.versions.some((v) => v.id === entityId)) return true
              }
              return false
            },
            onBatchUpdate: ({ deleted, patched, attribPatched, fullUpdated }) => {
              updateCachedData((draft) => {
                for (const page of draft?.pages || []) {
                  // Handle deletes
                  if (deleted) {
                    for (const { entityId } of deleted) {
                      const vIndex = page.versions.findIndex((v) => v.id === entityId)
                      if (vIndex !== -1) page.versions.splice(vIndex, 1)
                    }
                  }
                  // Handle simple patches
                  if (patched) {
                    for (const { entityId, field, value } of patched) {
                      const version = page.versions.find((v) => v.id === entityId)
                      if (version) {
                        // @ts-expect-error valid field
                        version[field] = value
                      }
                    }
                  }
                  // Handle attrib patched
                  if (attribPatched) {
                    for (const { entityId, parsedAttrib } of attribPatched) {
                      const version = page.versions.find((v) => v.id === entityId)
                      if (version) {
                        version.attrib = parsedAttrib
                        version.loadedAttribNames = null
                      }
                    }
                  }
                  // Handle full updates
                  if (fullUpdated) {
                    for (const updatedNode of fullUpdated) {
                      replaceVersion(page.versions, updatedNode)
                    }
                  }
                }
              })
            },
          })
          const token = PubSub.subscribe('entity.version', realtimeBatcher.handle)

          // Cleanup: unsubscribe when cache entry is removed
          await cacheEntryRemoved
          realtimeBatcher.clear()
          PubSub.unsubscribe(token)
          if (unsubscribeThumbnails) {
            unsubscribeThumbnails()
          }
        },
        keepUnusedDataFor: CACHE_TIME,
      },
    ),

    // custom query function that fetches versions by multiple parent ids -not infinite and gets 1000 versions max
    getVersionsByProducts: build.query<GetVersionsResult, GetVersionsByProductsArgs>({
      queryFn: async (args, { dispatch, forced }) => {
        const { productIds = [], desc, ...rest } = args

        // Helper function to fetch a page of versions
        const fetchVersionsPage = async (productId: string, cursor?: string) => {
          const queryParams: GetVersionsByProductIdQueryVariables = {
            ...rest,
            productIds: [productId],
          }

          if (desc) {
            if (cursor) queryParams.before = cursor
            queryParams.last = VERSIONS_BY_PRODUCT_ID_QUERY_COUNT
          } else {
            if (cursor) queryParams.after = cursor
            queryParams.first = VERSIONS_BY_PRODUCT_ID_QUERY_COUNT
          }

          return dispatch(
            enhancedVersionsPageApi.endpoints.GetVersionsByProductId.initiate(queryParams, {
              forceRefetch: forced,
            }),
          )
        }

        // for each product id, call getVersionsByProductId
        const promises = productIds.map((productId) => fetchVersionsPage(productId))

        // wait for all requests to settle (either fulfilled or rejected)
        const settledResults = await Promise.allSettled(promises)

        // Collect all versions from initial queries
        const allVersions: VersionNode[] = []
        const errors: Array<{ productId: string; error: any }> = []

        // Check each result for additional pages and fetch them if needed
        for (let i = 0; i < settledResults.length; i++) {
          const settledResult = settledResults[i]
          const productId = productIds[i]

          // Handle rejected promises
          if (settledResult.status === 'rejected') {
            console.error(`Error fetching versions for product ${productId}:`, settledResult.reason)
            errors.push({ productId, error: parseGQLErrorMessage(settledResult.reason) })
            continue
          }

          // Handle errors in fulfilled promises
          const result = settledResult.value
          if (result.error) {
            console.error(`Error fetching versions for product ${productId}:`, result.error)
            errors.push({
              productId,
              // @ts-expect-error - message
              error: parseGQLErrorMessage(result.error?.message || 'Unknown error'),
            })
            continue
          }

          if (!result.data) continue

          // Add initial page versions
          allVersions.push(...result.data.versions)

          // Check if there are more pages to fetch
          let pageInfo = result.data.pageInfo
          let pageCount = 1

          while (pageInfo && pageCount < MAX_PAGES_PER_PRODUCT) {
            const hasNextPage = desc ? pageInfo.hasPreviousPage : pageInfo.hasNextPage
            const cursor = pageInfo.endCursor

            if (!hasNextPage || !cursor) break

            // Fetch next page
            const nextPageResult = await fetchVersionsPage(productId, cursor)

            if (nextPageResult.error) {
              console.error(
                `Error fetching versions page ${pageCount + 1} for product ${productId}:`,
                nextPageResult.error,
              )
              errors.push({ productId, error: nextPageResult.error })
              break
            }

            if (!nextPageResult.data) break

            allVersions.push(...nextPageResult.data.versions)
            pageInfo = nextPageResult.data.pageInfo
            pageCount++
          }
        }

        // If some requests failed but we have data, log warning but return successful data
        if (errors.length > 0) {
          console.warn(
            `Partial success: ${errors.length} of ${productIds.length} products failed to fetch versions`,
            errors,
          )
        }

        return {
          data: {
            versions: allVersions,
            pageInfo: undefined, // pageInfo is undefined as we've flattened multiple queries
            errors: errors.length > 0 ? errors : undefined,
          },
        }
      },
      // Subscribes to version entity changes for expanded products
      // Only updates versions that belong to currently expanded products
      onCacheEntryAdded: async (arg, { updateCachedData, cacheEntryRemoved, dispatch }) => {
        let unsubscribeThumbnails: (() => void) | undefined

        unsubscribeThumbnails = subscribeToThumbnailUpdates(
          (messages: ThumbnailUpdateMessage[]) => {
            const relevantMessages = messages.filter((m) => m.project === arg.projectName)
            if (!relevantMessages.length) return

            updateCachedData((draft) => {
              relevantMessages.forEach((message) => {
                if (message.summary.entityType === 'version') {
                  const vIndex = draft.versions.findIndex((v) => v.id === message.summary.entityId)
                  if (vIndex !== -1) {
                    draft.versions[vIndex].thumbnailHash = message.summary.thumbnailHash || ''
                  }
                }
              })
            })
          },
          ['version'],
        )

        const realtimeBatcher = createVersionUpdateBatcher(arg.projectName, dispatch, {
          getBaseFilters: () => ({
            versionFilter: arg.versionFilter,
            taskFilter: arg.taskFilter,
            folderFilter: arg.folderFilter,
            representationFilter: arg.representationFilter,
            productIds: arg.productIds,
            latestPerFolder: arg.latestPerFolder,
          }),
          checkVersionInCache: (entityId, parentId) => {
            if (!parentId || !arg.productIds.includes(parentId)) return false
            let found = false
            updateCachedData((draft) => {
              found = draft.versions.some((v) => v.id === entityId)
            })
            return found
          },
          onBatchUpdate: ({ deleted, patched, attribPatched, fullUpdated }) => {
            updateCachedData((draft) => {
              // Handle deletes
              if (deleted) {
                for (const { entityId } of deleted) {
                  const vIndex = draft.versions.findIndex((v) => v.id === entityId)
                  if (vIndex !== -1) draft.versions.splice(vIndex, 1)
                }
              }
              // Handle simple patches
              if (patched) {
                for (const { entityId, field, value } of patched) {
                  const version = draft.versions.find((v) => v.id === entityId)
                  if (version) {
                    // @ts-expect-error valid field
                    version[field] = value
                  }
                }
              }
              // Handle attrib patches
              if (attribPatched) {
                for (const { entityId, parsedAttrib } of attribPatched) {
                  const version = draft.versions.find((v) => v.id === entityId)
                  if (version) {
                    version.attrib = parsedAttrib
                    version.loadedAttribNames = null
                  }
                }
              }
              // Handle full updates
              if (fullUpdated) {
                for (const updatedNode of fullUpdated) {
                  replaceVersion(draft.versions, updatedNode)
                }
              }
            })
          },
        })
        const token = PubSub.subscribe('entity.version', realtimeBatcher.handle)

        // Cleanup: unsubscribe when cache entry is removed
        await cacheEntryRemoved
        realtimeBatcher.clear()
        PubSub.unsubscribe(token)
        if (unsubscribeThumbnails) {
          unsubscribeThumbnails()
        }
      },
      // the loaded rows fill in a new column (useAttribBackfill) instead of loading again
      serializeQueryArgs: ({ queryArgs }) => omitRowAttribNames(queryArgs),
      providesTags: provideTagsForVersionsResult,
      keepUnusedDataFor: CACHE_TIME,
    }),

    // enhance GetProducts with an infinite query
    getProductsInfinite: build.infiniteQuery<GetProductsResult, GetProductsArgs, ProductsPageParam>(
      {
        infiniteQueryOptions: {
          initialPageParam: { cursor: '', desc: false },
          // Calculate the next page param based on current page response and params
          getNextPageParam: (lastPage, _allPages, lastPageParam, _allPageParams) => {
            // Use the endCursor from the query as the next page param
            const pageInfo = lastPage.pageInfo
            const desc = lastPageParam.desc
            const hasNextPage = desc ? pageInfo?.hasPreviousPage : pageInfo?.hasNextPage

            if (!hasNextPage || !pageInfo?.endCursor) return undefined

            return {
              cursor: pageInfo?.endCursor,
              desc: lastPageParam.desc,
            }
          },
        },
        queryFn: async ({ queryArg, pageParam }, api) => {
          let result
          try {
            const { sortBy, desc, folderIds, ...rest } = queryArg
            const { cursor } = pageParam

            // Build the query parameters for GetProducts query
            const queryParams: any = {
              ...rest,
            }

            // Add cursor-based pagination
            if (sortBy) {
              queryParams.sortBy = sortBy
              if (desc) {
                queryParams.before = cursor || undefined
                queryParams.last = VP_INFINITE_QUERY_COUNT
              } else {
                queryParams.after = cursor || undefined
                queryParams.first = VP_INFINITE_QUERY_COUNT
              }
            } else {
              queryParams.after = cursor || undefined
              queryParams.first = VP_INFINITE_QUERY_COUNT
            }

            // if folderIds have a length, add them to the query params
            if (folderIds && folderIds.length) {
              queryParams.folderIds = folderIds
            }

            // Call the existing GetProducts gql query
            result = await api.dispatch(
              enhancedVersionsPageApi.endpoints.GetProducts.initiate(queryParams, {
                forceRefetch: true,
              }),
            )

            if (result.error) throw result.error
            const fallback = {
              products: [],
              pageInfo: {
                hasNextPage: false,
                endCursor: null,
                startCursor: null,
                hasPreviousPage: false,
              },
            }

            // Return the products directly as required by the infinite query format
            return {
              data: result.data || fallback,
            }
          } catch (e: any) {
            console.error('Error in getProductsInfiniteQuery queryFn:', e)
            return { error: normalizeQueryError(e) }
          }
        },
        // the loaded rows fill in a new column (useAttribBackfill) instead of loading again
        serializeQueryArgs: ({ queryArgs }) => omitRowAttribNames(queryArgs),
        providesTags: provideTagsForProductsInfinite,
        // Subscribes to product entity changes and updates cache accordingly
        // Handles: update, delete operations

        onCacheEntryAdded: async (
          arg,
          { updateCachedData, cacheEntryRemoved, dispatch, getCacheEntry },
        ) => {
          let unsubscribeThumbnails: (() => void) | undefined

          unsubscribeThumbnails = subscribeToThumbnailUpdates(
            (messages: ThumbnailUpdateMessage[]) => {
              const relevantMessages = messages.filter((m) => m.project === arg.projectName)
              if (!relevantMessages.length) return

              updateCachedData((draft) => {
                relevantMessages.forEach((message) => {
                  if (message.summary.entityType === 'version') {
                    draft.pages.forEach((page) => {
                      page.products.forEach((p) => {
                        if (p.featuredVersion?.id === message.summary.entityId) {
                          p.featuredVersion.thumbnailHash = message.summary.thumbnailHash || ''
                        }
                      })
                    })
                  }
                })
              })
            },
            ['version'],
          )

          // Refetch and update products in one request per realtime batch.
          const refetchProducts = async (productIds: string[], isActive: () => boolean) => {
            const queryParams: any = {
              projectName: arg.projectName,
              productIds,
              productFilter: arg.productFilter,
              versionFilter: arg.versionFilter,
              taskFilter: arg.taskFilter,
              representationFilter: arg.representationFilter,
              folderIds: arg.folderIds?.length ? arg.folderIds : undefined,
              first: productIds.length,
            }

            const result = await dispatch(
              enhancedVersionsPageApi.endpoints.GetProducts.initiate(queryParams, {
                forceRefetch: true,
              }),
            )

            if (result.error || !isActive()) return

            updateCachedData((draft) => {
              const productsById = new Map(
                (result.data?.products || []).map((product: ProductNode) => [product.id, product]),
              )
              productIds.forEach((productId) => {
                let productToCache = productsById.get(productId)
                let cachedProduct: ProductNode | undefined
                for (const page of draft.pages) {
                  cachedProduct = page.products.find((product) => product.id === productId)
                  if (cachedProduct) break
                }

                if (productToCache && cachedProduct) {
                  const cachedVersionIds = new Set(cachedProduct.versions.map(({ id }) => id))
                  const versions = productToCache.versions.filter(({ id }) =>
                    cachedVersionIds.has(id),
                  )
                  let featuredVersion = cachedProduct.featuredVersion
                  if (productToCache.featuredVersion === null) {
                    featuredVersion = null
                  } else if (
                    productToCache.featuredVersion &&
                    cachedVersionIds.has(productToCache.featuredVersion.id)
                  ) {
                    featuredVersion = productToCache.featuredVersion
                  } else if (
                    !featuredVersion ||
                    !versions.some(({ id }) => id === featuredVersion?.id)
                  ) {
                    featuredVersion = null
                  }

                  productToCache = { ...productToCache, versions, featuredVersion }
                }

                updatePagedCache(
                  draft.pages,
                  productId,
                  productToCache,
                  'products',
                  (getPrimarySortKey(arg.sortBy) || 'createdAt') as keyof ProductNode,
                  arg.desc || false,
                )
              })
            })
          }

          const productBatcher = createRealtimeBatcher(
            async (messages: { topic: string; message: any }[], isActive) => {
              const cachedProductIds = new Set(
                getCacheEntry().data?.pages.flatMap((page) =>
                  page.products.map((product) => product.id),
                ) || [],
              )
              // new products are not streamed in, they show after a sync (#2160)
              const productIds: string[] = messages
                .map(({ message }) => message.summary?.entityId)
                .filter((id) => id && cachedProductIds.has(id))

              if (productIds.length) {
                await refetchProducts([...new Set(productIds)], isActive)
              }
            },
            ({ message }) => message.summary?.entityId || message.id,
          )

          // Subscribe to version entity changes - refetch parent product when version changes
          // This ensures product's versions list and featuredVersion stay up-to-date
          const realtimeBatcher = createVersionUpdateBatcher(arg.projectName, dispatch, {
            getBaseFilters: () => ({
              versionFilter: arg.versionFilter,
              productFilter: arg.productFilter,
              taskFilter: arg.taskFilter,
              folderFilter: arg.folderFilter,
              representationFilter: arg.representationFilter,
              folderIds: arg.folderIds?.length ? arg.folderIds : undefined,
            }),
            checkVersionInCache: (entityId, parentId) => {
              let found = false
              updateCachedData((draft) => {
                found = draft.pages.some((page) =>
                  page.products.some(
                    (p) => p.id === parentId && p.featuredVersion?.id === entityId,
                  ),
                )
              })
              return found
            },
            onBatchUpdate: ({ deleted, patched, attribPatched, fullUpdated }) => {
              updateCachedData((draft) => {
                for (const page of draft?.pages || []) {
                  for (const p of page.products) {
                    const featuredId = p.featuredVersion?.id
                    if (!featuredId) continue

                    // Handle deletes
                    if (deleted) {
                      if (deleted.some((d) => d.entityId === featuredId && d.parentId === p.id)) {
                        // Version deleted, need to refetch product to update featuredVersion
                        // Using a set to track which products need refetch to avoid multiple calls
                        productsToRefetch.add(p.id)
                      }
                    }

                    // Handle simple patches
                    if (patched) {
                      for (const { entityId, field, value, parentId } of patched) {
                        if (p.id === parentId && featuredId === entityId && p.featuredVersion) {
                          // @ts-expect-error valid field
                          p.featuredVersion[field] = value
                        }
                      }
                    }

                    // Handle attrib patches
                    if (attribPatched) {
                      for (const { entityId, parsedAttrib } of attribPatched) {
                        if (featuredId === entityId && p.featuredVersion) {
                          p.featuredVersion.attrib = parsedAttrib
                          p.featuredVersion.loadedAttribNames = null
                        }
                      }
                    }

                    // Handle full updates
                    if (fullUpdated) {
                      for (const updatedNode of fullUpdated) {
                        if (featuredId === updatedNode.id && p.featuredVersion) {
                          p.featuredVersion = updatedNode
                        }
                      }
                    }
                  }
                }
              })

              // If any products need full refetch (due to deletes or new version becoming featured)
              // we trigger that now
              for (const productId of productsToRefetch) {
                refetchProducts([productId], () => true)
              }
              productsToRefetch.clear()
            },
          })
          const versionToken = PubSub.subscribe('entity.version', realtimeBatcher.handle)
          const productToken = PubSub.subscribe('entity.product', (topic: string, message: any) => {
            if (message?.summary?.entityId) productBatcher.add({ topic, message })
          })

          const productsToRefetch = new Set<string>()

          // Cleanup: unsubscribe when cache entry is removed
          await cacheEntryRemoved
          productBatcher.clear()
          realtimeBatcher.clear()
          PubSub.unsubscribe(productToken)
          PubSub.unsubscribe(versionToken)
          if (unsubscribeThumbnails) {
            unsubscribeThumbnails()
          }
        },
        keepUnusedDataFor: CACHE_TIME,
      },
    ),

    // Grouped versions query - fetches versions for multiple group filters
    getGroupedVersionsList: build.query<GetGroupedVersionsListResult, GetGroupedVersionsListArgs>({
      queryFn: async (args, api) => {
        const {
          projectName,
          groups,
          groupFilterKey = 'versionFilter',
          versionFilter, // most of the time overridden by group filters
          productFilter,
          taskFilter,
          folderFilter,
          representationFilter,
          folderIds,
          versionIds,
          productIds,
          desc,
          sortBy,
          featuredOnly,
          featuredOnlyEntityType,
          latestPerFolder,
          hasReviewables,
        } = args
        try {
          const promises = []
          // a refresh reloads every group, otherwise only the new or grown ones
          const cachedGroups = api.forced
            ? new Map<string, VersionNode[]>()
            : getCachedGroupItems<VersionNode>(
                api.getState(),
                'getGroupedVersionsList',
                args,
                (data) => data?.versions,
              )
          for (const group of groups) {
            if (cachedGroups.has(group.value)) continue
            const count = group.count || 500

            const queryParams = {
              projectName,
              // base filters
              productFilter,
              taskFilter,
              folderFilter,
              representationFilter,
              versionFilter,
              // specific group filter
              [groupFilterKey]: group.filter,
              folderIds: folderIds?.length ? folderIds : undefined,
              versionIds: versionIds?.length ? versionIds : undefined,
              productIds: productIds?.length ? productIds : undefined,
              sortBy: sortBy,
              featuredOnly,
              featuredOnlyEntityType,
              latestPerFolder,
              hasReviewables,
              ...pickVersionAttribArgs(args),
              group: group.value,
            } as GetVersionsQueryVariables & { group: string }

            if (desc) {
              queryParams.last = count
            } else {
              queryParams.first = count
            }

            const promise = api.dispatch(
              enhancedVersionsPageApi.endpoints.GetVersions.initiate(
                queryParams as GetVersionsQueryVariables,
                {
                  forceRefetch: true,
                },
              ),
            )
            promises.push(promise)
          }

          const result = await Promise.all(promises)
          promises.forEach((promise) => promise.unsubscribe())
          const fetchedGroups = new Map<string, VersionNode[]>()

          for (const res of result) {
            if (res.error) throw res.error

            // get group value
            // @ts-expect-error - we know group does exist on res.originalArgs
            const groupValue = res.originalArgs?.group as string

            const hasNextPage =
              res.data?.pageInfo?.hasNextPage || res.data?.pageInfo?.hasPreviousPage || false

            const groupVersions =
              res.data?.versions.map((version, i, a) => ({
                ...version,
                groups: [
                  {
                    value: groupValue,
                    hasNextPage: i === a.length - 1 && hasNextPage ? groupValue : undefined,
                  },
                ],
              })) || []

            fetchedGroups.set(groupValue, groupVersions)
          }

          // read the cache again: reused groups may have been patched while fetching
          const latestGroups = cachedGroups.size
            ? getCachedGroupItems<VersionNode>(
                api.getState(),
                'getGroupedVersionsList',
                args,
                (data) => data?.versions,
              )
            : cachedGroups
          const versions = groups.flatMap(
            ({ value }) =>
              fetchedGroups.get(value) ?? latestGroups.get(value) ?? cachedGroups.get(value) ?? [],
          )

          return {
            data: {
              versions,
            },
          }
        } catch (error: any) {
          console.error('Error in getGroupedVersionsList queryFn:', error)
          return { error: normalizeQueryError(error) }
        }
      },
      // the loaded rows fill in a new column (useAttribBackfill) instead of loading again
      serializeQueryArgs: ({ queryArgs }) => omitRowAttribNames(queryArgs),
      providesTags: provideTagsForVersionsResult,
      // Subscribes to version entity changes and updates cache accordingly
      // Handles: update, delete operations for grouped versions view
      onCacheEntryAdded: async (arg, { updateCachedData, cacheEntryRemoved, dispatch }) => {
        let unsubscribeThumbnails: (() => void) | undefined

        unsubscribeThumbnails = subscribeToThumbnailUpdates(
          (messages: ThumbnailUpdateMessage[]) => {
            const relevantMessages = messages.filter((m) => m.project === arg.projectName)
            if (!relevantMessages.length) return

            updateCachedData((draft) => {
              relevantMessages.forEach((message) => {
                if (message.summary.entityType === 'version') {
                  const vIndex = draft.versions.findIndex((v) => v.id === message.summary.entityId)
                  if (vIndex !== -1) {
                    draft.versions[vIndex].thumbnailHash = message.summary.thumbnailHash || ''
                  }
                }
              })
            })
          },
          ['version'],
        )

        const realtimeBatcher = createVersionUpdateBatcher(arg.projectName, dispatch, {
          getBaseFilters: () => ({
            versionFilter: arg.versionFilter,
            productFilter: arg.productFilter,
            taskFilter: arg.taskFilter,
            folderFilter: arg.folderFilter,
            representationFilter: arg.representationFilter,
            folderIds: arg.folderIds?.length ? arg.folderIds : undefined,
            sortBy: arg.sortBy,
            featuredOnly: arg.featuredOnly,
            featuredOnlyEntityType: arg.featuredOnlyEntityType,
            latestPerFolder: arg.latestPerFolder,
            hasReviewables: arg.hasReviewables,
          }),
          checkVersionInCache: (entityId) => {
            let found = false
            updateCachedData((draft) => {
              found = draft.versions.some((v) => v.id === entityId)
            })
            return found
          },
          onBatchUpdate: ({ deleted, patched, attribPatched, fullUpdated }) => {
            updateCachedData((draft) => {
              // Handle deletes
              if (deleted) {
                for (const { entityId } of deleted) {
                  const vIndex = draft.versions.findIndex((v) => v.id === entityId)
                  if (vIndex !== -1) draft.versions.splice(vIndex, 1)
                }
              }
              // Handle patches
              if (patched) {
                for (const { entityId, field, value } of patched) {
                  const version = draft.versions.find((v) => v.id === entityId)
                  if (version) {
                    // @ts-expect-error valid field
                    version[field] = value
                  }
                }
              }
              // Handle attrib patches
              if (attribPatched) {
                for (const { entityId, parsedAttrib } of attribPatched) {
                  const version = draft.versions.find((v) => v.id === entityId)
                  if (version) {
                    version.attrib = parsedAttrib
                    version.loadedAttribNames = null
                  }
                }
              }
              // Handle full updates
              if (fullUpdated) {
                for (const updatedNode of fullUpdated) {
                  const index = draft.versions.findIndex((v) => v.id === updatedNode.id)
                  if (index !== -1) {
                    // Preserve groups when updating
                    const originalGroups = draft.versions[index].groups
                    draft.versions[index] = { ...updatedNode, groups: originalGroups }
                  }
                }
              }
            })
          },
        })
        const token = PubSub.subscribe('entity.version', realtimeBatcher.handle)

        // Cleanup: unsubscribe when cache entry is removed
        await cacheEntryRemoved
        realtimeBatcher.clear()
        PubSub.unsubscribe(token)
        if (unsubscribeThumbnails) {
          unsubscribeThumbnails()
        }
      },
      keepUnusedDataFor: CACHE_TIME,
    }),
  }),
})

// export gql endpoints
export const {
  useGetVersionsQuery,
  useGetProductsColumnStatsQuery,
  useGetVersionsColumnStatsQuery,
} = enhancedVersionsPageApi
// export custom queries
export const {
  useGetVersionsInfiniteInfiniteQuery: useGetVersionsInfiniteQuery,
  useGetVersionsByProductsQuery,
  useGetProductsInfiniteInfiniteQuery: useGetProductsInfiniteQuery,
  useGetGroupedVersionsListQuery,
} = injectedVersionsPageApi

// export API instances for cache manipulation
export { enhancedVersionsPageApi, injectedVersionsPageApi }
