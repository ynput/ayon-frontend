import {
  buildMetricTargets,
  fillListItemAttribs,
  loadListItemAttribs,
  mergeFieldStats,
  refreshActiveAndPurgeOthers,
  refreshListsMembership,
  refreshOtherActiveQueries,
  shouldSkipColumnStats,
  toListItemsStatsTargets,
  totalRowsFromStats,
  useGetListItemsColumnStatsQuery,
  useGetListItemsInfiniteInfiniteQuery,
  SubTaskNode,
} from '@shared/api'
import type { EntityListItem, FieldStats, GetListItemsResult, StatsEntity } from '@shared/api'
import { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
import { SortingState } from '@tanstack/react-table'
import { useMemo } from 'react'
import type { EntityLink, GetEntityLinksArgs } from '@shared/api/queries/links/getEntityLinks'
import {
  RESTRICTED_ENTITY_TYPE,
  RESTRICTED_ENTITY_NAME,
} from '@shared/containers/ProjectTreeTable/utils/restrictedEntity'
import { sanitizeQueryFilter } from '@shared/containers/ProjectTreeTable/utils/sanitizeQueryFilter'
import { expandRelativeDates } from '@shared/containers/ProjectTreeTable/utils/expandRelativeDates'
import { useAttribBackfill, useQueryArgumentChangeLoading } from '@shared/hooks'
import { buildSortArgs } from '@shared/util'
import { extractSearchFromFilters } from '../util/searchToQueryFilter'
import { splitFeaturedVersionFilter } from '../util/featuredVersionFilter'
import { OnSyncDataCallback, usePowerpack, useProjectContext } from '@shared/context'
import {
  useEntityLinks,
  useListsViewSettings,
  useProjectDataContext,
  useViewsContext,
} from '@shared/containers'
import {
  getColumnSortKey,
  getFolderAttribSortKey,
} from '@shared/containers/ProjectTreeTable/buildTreeTableColumns'
import { useAppDispatch } from '@state/store'
import { COMPARE_ENTITY_COLUMN_PREFIX } from '../listValues/columns'
import { toEntityValueKeys } from '../listValues/entityValueFilter'

const NO_ATTRIB_NAMES: string[] = []
const NO_ITEMS: GetListItemsResult['items'] = []

// Extend EntityListItem to include links
export type EntityListItemWithLinks = Omit<EntityListItem, 'subtasks'> & {
  links: EntityLink[]
  subtasks?: SubTaskNode[]
}

interface UseGetListItemsDataProps {
  projectName: string
  listId?: string
  sorting: SortingState
  filters?: QueryFilter
  skip?: boolean
  entityType?: string
  skipLinks?: boolean
  showComments?: boolean
  isLoadingViews: boolean
  defaultColumnVisibility: Record<string, boolean>
  // attributes the table shows from the entity, so they sort and filter by entity values
  readsEntityValue?: (attrib: string) => boolean
  // the items' attributes the table shows (list and entity values), all of them when not set
  attribNames?: string[]
  // the attributes of the items' folders (folder_attrib_* columns)
  folderAttribNames?: string[]
}

export interface UseGetListItemsDataReturn {
  data: EntityListItemWithLinks[]
  isLoading: boolean
  isFetchingNextPage: boolean
  hasNextPage: boolean
  isUninitialized: boolean
  // any fetch of the list items, also background refetches (isLoading only shows argument changes)
  isFetching: boolean
  queryFilter?: string
  search?: string
  isError: boolean
  error?: unknown

  refetch: () => void
  fetchNextPage: () => void
  onSyncData: OnSyncDataCallback
  fieldStats: FieldStats[]
  fieldStatsLoading: boolean
  fieldStatsError: boolean
  mainCountLabels: { primary: string }
  queryArgs: {
    filter?: string
    search?: string
    featuredOnly?: string[]
    sortBy?: string | string[]
    desc?: boolean
  }
}

const useGetListItemsData = ({
  projectName,
  listId,
  entityType,
  sorting,
  filters = { conditions: [], operator: 'and' },
  skip,
  skipLinks = true,
  showComments = false,
  isLoadingViews,
  defaultColumnVisibility,
  readsEntityValue,
  attribNames,
  folderAttribNames,
}: UseGetListItemsDataProps): UseGetListItemsDataReturn => {
  const dispatch = useAppDispatch()
  const { projectName: contextProjectName } = useProjectContext()
  const { attribFields } = useProjectDataContext()
  const { columns } = useListsViewSettings()
  const { powerLicense } = usePowerpack()
  const { isLoadingViews: areViewsLoading } = useViewsContext()
  const statsEntity = (
    entityType === 'folder' ||
    entityType === 'task' ||
    entityType === 'product' ||
    entityType === 'version'
      ? entityType
      : undefined
  ) as StatsEntity | undefined
  const statsProjectName = contextProjectName || projectName
  const { search, filters: filtersWithoutSearch } = extractSearchFromFilters(filters)
  // the Lists filter, Latest, Latest Done and Hero included; requests split them out
  const queryFilterString = filtersWithoutSearch.conditions?.length
    ? JSON.stringify(
        toEntityValueKeys(
          sanitizeQueryFilter(expandRelativeDates(filtersWithoutSearch)),
          readsEntityValue,
        ),
      )
    : ''
  const { filter: itemsFilter, featuredOnly } = useMemo(
    () => splitFeaturedVersionFilter(queryFilterString),
    [queryFilterString],
  )

  // Create sort params for infinite query
  const parseSorting = (sorting?: string): string | undefined => {
    if (!sorting) return undefined
    const sortId = getColumnSortKey(sorting, true, entityType) ?? ''
    const scopedTypeSortKeys: Record<string, string> = {
      folder_subType: entityType === 'folder' ? 'entity_folderType' : 'parentFolderType',
      task_subType: entityType === 'task' ? 'entity_taskType' : 'parentTaskType',
      product_subType: entityType === 'product' ? 'entity_productType' : 'parentProductType',
    }

    if (scopedTypeSortKeys[sorting]) return scopedTypeSortKeys[sorting]
    const folderAttribSortKey = getFolderAttribSortKey(sorting)
    if (folderAttribSortKey) return folderAttribSortKey
    // compare view column with the entities' values
    if (sorting.startsWith(COMPARE_ENTITY_COLUMN_PREFIX)) {
      return `entityAttrib.${sorting.slice(COMPARE_ENTITY_COLUMN_PREFIX.length)}`
    }

    let parsedSortId = sortId
    if (sorting === 'name' && entityType === 'version') {
      parsedSortId = 'path'
    } else if (parsedSortId.startsWith('attrib') && parsedSortId.includes('_')) {
      // convert attrib sorting to query format
      const attrib = parsedSortId.slice(parsedSortId.indexOf('_') + 1)
      parsedSortId = readsEntityValue?.(attrib) ? `entityAttrib.${attrib}` : `attrib.${attrib}`
    } else if (sorting === 'subType') {
      switch (entityType) {
        case 'task':
          parsedSortId = 'entity_taskType'
          break
        case 'folder':
          parsedSortId = 'entity_folderType'
          break
        case 'product':
          parsedSortId = 'parent_productType'
          break
        case 'version':
          parsedSortId = 'parent_productType'
          break
      }
    } else if (parsedSortId === 'product') {
      // backend resolves productName to the related product's name (per entity type)
      parsedSortId = 'productName'
    } else if (sorting === 'folder_entity' || sorting === 'folder') {
      parsedSortId = 'folderPath'
    } else {
      // add entity prefix to entity fields
      parsedSortId = `entity_${parsedSortId}`
    }

    return parsedSortId
  }

  const { sortBy, desc } = buildSortArgs(
    sorting.map((sort) => ({ key: parseSorting(sort.id), desc: sort.desc })),
  )

  const listItemsArgs = {
    projectName,
    listId: listId || '',
    sortBy,
    desc,
    filter: itemsFilter,
    search,
    featuredOnly,
    showComments,
    itemAttribNames: attribNames,
    entityAttribNames: attribNames,
    folderAttribNames,
    withFolderAttrib: !folderAttribNames || !!folderAttribNames.length,
  }

  const {
    data: itemsInfiniteData,
    currentData: currentItemsInfiniteData,
    isLoading: isLoadingRaw,
    isFetching: isFetchingListItems,
    isFetchingNextPage,
    fetchNextPage,
    hasNextPage,
    isUninitialized,
    isError,
    error,
    refetch: refetchListItems,
  } = useGetListItemsInfiniteInfiniteQuery(listItemsArgs, {
    initialPageParam: { cursor: '' },
    skip: !projectName || !listId || isLoadingViews || skip,
  })

  // Only show loading when query arguments change, not on background refetches
  const isFetching = useQueryArgumentChangeLoading(
    {
      projectName: projectName || '',
      listId: listId || '',
      sortBy: sortBy?.toString() || '',
      desc,
      filter: queryFilterString || '',
      search: search || '',
    },
    isFetchingListItems,
  )

  const isLoading = isLoadingRaw || isFetching

  const statsTargets = useMemo(
    () =>
      statsEntity
        ? toListItemsStatsTargets(
            buildMetricTargets({
              entity: statsEntity,
              attribs: attribFields.filter((field) => field.scope?.includes(statsEntity)),
              columnVisibility: columns.columnVisibility,
              defaultColumnVisibility,
              columnSummaries: columns.columnSummaries,
              columnSummaryScopes: columns.columnSummaryScopes,
            }),
            statsEntity,
          )
        : [],
    [
      statsEntity,
      attribFields,
      columns.columnVisibility,
      columns.columnSummaries,
      columns.columnSummaryScopes,
      defaultColumnVisibility,
    ],
  )

  const statsArgs = {
    projectName: statsProjectName,
    listId: listId || '',
    filter: itemsFilter,
    search,
    featuredOnly,
    targets: statsTargets,
  }
  const skipStats =
    !statsProjectName ||
    !listId ||
    !statsEntity ||
    !powerLicense ||
    isLoadingViews ||
    areViewsLoading ||
    shouldSkipColumnStats(
      columns.columnSummaries,
      columns.columnSummaryScopes,
      columns.columnVisibility,
      defaultColumnVisibility,
    )
  const {
    data: itemStats,
    isLoading: fieldStatsLoading,
    isError: fieldStatsError,
    isUninitialized: isStatsUninitialized,
  } = useGetListItemsColumnStatsQuery(statsArgs, { skip: skipStats })

  const fieldStats = useMemo(() => {
    const items = itemStats ?? []
    const mainCount: FieldStats = {
      columnName: 'name',
      primaryCount: itemStats ? totalRowsFromStats(items) : undefined,
    }
    return mergeFieldStats([...items, mainCount])
  }, [itemStats])

  const handleFetchNextPage = () => {
    if (hasNextPage) {
      console.log('fetching next page')
      fetchNextPage()
    }
  }
  const buildRestrictedItem = (
    i: GetListItemsResult['items'][number],
  ): EntityListItemWithLinks => ({
    active: true,
    name: RESTRICTED_ENTITY_NAME,
    id: i.id, // Use the actual list item ID from the backend
    entityId: i.entityId,
    entityType: RESTRICTED_ENTITY_TYPE,
    listAttrib: {},
    entityAttrib: {},
    ownAttrib: [],
    status: '',
    tags: [],
    updatedAt: '',
    createdAt: '', // <-- required to match EntityListItemWithLinks type
    createdBy: null,
    updatedBy: null,
    position: 0,
    ownItemAttrib: [],
    links: [],
    parents: [],
    subtasks: [],
  })

  // Extract tasks from infinite query data correctly
  const data = useMemo(() => {
    if (!itemsInfiniteData?.pages) return []
    return itemsInfiniteData.pages.flatMap(
      (page) =>
        page.items?.map((i) => {
          // Check if item is restricted (has entityType 'unknown' or missing name)
          if (!i || i.entityType === RESTRICTED_ENTITY_TYPE || !i.name) {
            return buildRestrictedItem(i)
          }
          return i
        }) || [],
    )
  }, [itemsInfiniteData?.pages])

  // a column shown after the items were loaded is filled in for them. Only the items of the
  // shown list: `data` keeps the previous list's items while another list loads.
  const currentItems = useMemo(
    () => currentItemsInfiniteData?.pages.flatMap((page) => page.items || []) || NO_ITEMS,
    [currentItemsInfiniteData?.pages],
  )
  useAttribBackfill({
    entities: currentItems,
    names: attribNames || NO_ATTRIB_NAMES,
    scope: `${projectName}/${listId}`,
    skip: !attribNames || !listId,
    load: (ids, names) => loadListItemAttribs(dispatch, projectName, listId || '', ids, names),
    apply: (values, names) =>
      dispatch((_dispatch, getState) =>
        fillListItemAttribs(dispatch, getState(), { values, names }),
      ),
  })

  // Get visible entities for link fetching
  const visibleEntityIds = useMemo(() => {
    return new Set(data.map((item) => item.entityId))
  }, [data])

  const entityLinks = useEntityLinks({
    projectName,
    entityType: entityType as GetEntityLinksArgs['entityType'],
    entityIds: visibleEntityIds,
    skip: !entityType || skip || skipLinks,
  })
  const linksMap = entityLinks.links

  // Enhance data with links
  const dataWithLinks = useMemo(() => {
    return data.map((item) => ({
      ...item,
      links: linksMap.get(item.entityId) || [],
    }))
  }, [data, linksMap])

  const onSyncData: OnSyncDataCallback = async (updates = []) => {
    const isFullSync = updates.length === 0
    const hasListItemUpdates = updates.some((update) =>
      update.topic.startsWith('entity_list.changed'),
    )
    const hasLinkUpdates = updates.some((update) => update.topic.startsWith('link'))

    const syncLinks = (isFullSync || hasLinkUpdates) && !entityLinks.isUninitialized
    const syncListItems = isFullSync || hasListItemUpdates
    const syncStats = (isFullSync || hasListItemUpdates) && !isStatsUninitialized

    if (!syncLinks && !syncListItems && !syncStats) return

    const queriesToRefresh: { endpointName: string; args: unknown }[] = []
    if (syncLinks) {
      queriesToRefresh.push({ endpointName: 'getEntityLinks', args: entityLinks.args })
    }
    if (syncListItems) {
      queriesToRefresh.push({ endpointName: 'getListItemsInfinite', args: listItemsArgs })
    }
    if (syncStats) {
      queriesToRefresh.push({ endpointName: 'GetListItemsColumnStats', args: statsArgs })
    }

    await Promise.all([
      ...queriesToRefresh.map(({ endpointName, args }) =>
        dispatch(
          refreshActiveAndPurgeOthers(endpointName, args, {
            refreshOtherActiveQueries: false,
          }),
        ).unwrap(),
      ),
      // the Lists and Review sessions columns
      syncListItems && dispatch(refreshListsMembership(projectName)),
    ])
    await Promise.all(
      queriesToRefresh.map(({ endpointName, args }) =>
        dispatch(refreshOtherActiveQueries(endpointName, args)),
      ),
    )
  }

  return {
    data: dataWithLinks,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    isUninitialized,
    isFetching: isFetchingListItems,
    // the Lists filter and search, featured versions in the filter (splitFeaturedVersionFilter)
    queryFilter: queryFilterString || undefined,
    search: listItemsArgs.search,
    onSyncData,
    isError,
    error,
    fetchNextPage: handleFetchNextPage,
    refetch: refetchListItems,
    fieldStats,
    fieldStatsLoading,
    fieldStatsError,
    mainCountLabels: { primary: statsEntity ? `${statsEntity}s` : 'items' },
    // the items query's filter, search and sorting, for exports
    queryArgs: {
      filter: listItemsArgs.filter,
      search: listItemsArgs.search,
      featuredOnly: listItemsArgs.featuredOnly,
      sortBy: listItemsArgs.sortBy,
      desc: listItemsArgs.desc,
    },
  }
}

export default useGetListItemsData
