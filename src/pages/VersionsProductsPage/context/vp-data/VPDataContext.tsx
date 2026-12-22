import {
  EntityGroup,
  useGetVersionsByProductsQuery,
  useGetVersionsInfiniteQuery,
} from '@shared/api'
import { useGetProductsInfiniteQuery } from '@shared/api/queries'
import { flattenInfiniteVersionsData, flattenInfiniteProductsData } from '@shared/api'
import { FC, ReactNode, useMemo, useState, useEffect, useRef, useCallback } from 'react'
import { VersionsDataContext } from './VPDataContextInstance'
import {
  buildVPMaps,
  VersionNodeExtended,
  ProductNodeExtended,
  determineLoadingVP,
  extractFilters,
  resolveExtensionFilter,
} from '../../util'
import { buildSortArgs, getRequestErrorString } from '@shared/util'

const getQueryErrorMessage = (error: unknown): string => {
  return getRequestErrorString(error)
}
import { useBuildVersionsTableData } from '../../hooks/useBuildVersionsTableData'
import {
  checkColumnVisibility,
  getColumnSortKey,
  getFolderAttribSortKey,
  TableRow,
  useExpandedState,
  useProjectDataContext,
  useQueryFilters,
  buildQueryFilters,
  useSelectedFolders,
  resolveSlicerFolders,
  scopeIdsToFolders,
  useViewsContext,
} from '@shared/containers'
import {
  ProjectTableStateContext,
  toTableStateFilters,
  nonEmptyIds,
  useTableStateConsumers,
} from '@shared/containers/ProjectTreeTable'
import type { ProjectTableState, VersionQueryArgs } from '@ynput/ayon-addon'
import { ExpandedState, OnChangeFn } from '@tanstack/react-table'
import { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
import {
  splitClientFiltersByScope,
  splitFiltersByScope,
} from '@shared/components/SearchFilter/useBuildFilterOptions'
import { splitAdvancedFilterByScope } from '@shared/containers/ProjectTreeTable/utils/advancedFilter'
import { useSelectedEntityIds, useSlicerPanelSelections } from '@shared/containers/Slicer'
import { useVPViewsContext } from '../vp-views/VPViewsContextInstance'
import { useQueryArgumentChangeLoading } from '@shared/hooks'
import { toast } from 'react-toastify'
import { OnSyncDataCallback, useProjectFoldersContext } from '@shared/context'
import type { FieldStats } from '@shared/api'
import {
  refreshActiveAndPurgeOthers,
  refreshListsMembership,
  refreshOtherActiveQueriesOf,
} from '@shared/api'
import {
  DEFAULT_FEATURED_ORDER,
  FEATURED_VERSION_TYPES,
} from '../../../../../shared/src/components/FeaturedVersionOrder/FeaturedVersionOrderHelpers'
import useVersionsGroupBy from '../../hooks/useVersionsGroupBy'
import { useVPColumnStats } from '../../hooks/useVPColumnStats'
import { useAppDispatch } from '@state/store'
import { useVPLinks } from './useVPLinks'
import type { LinksTableData } from '@shared/containers'

// Stable default filter to prevent unnecessary re-renders
const EMPTY_FILTER: QueryFilter = { conditions: [] }

const SORT_BY_FIELD_MAP: Record<string, string> = {
  name: 'path',
  subType: 'productType',
  folder_entity: 'folderName',
  folder_subType: 'folderType',
  task_subType: 'taskType',
  product_productBaseType: 'productBaseType',
  product: 'productName',
}

// Sort keys (as sent to the API) that an entity type can't be sorted by
const EXCLUDED_SORT_FIELDS: Record<'version' | 'product', string[]> = {
  version: [],
  product: ['author', 'productName'],
}

export type VersionMap = Map<string, VersionNodeExtended>
export type ProductMap = Map<string, ProductNodeExtended>

export interface VersionsDataContextValue {
  //   EXPANDED
  expanded: ExpandedState
  setExpanded: (expanded: ExpandedState) => void
  updateExpanded: OnChangeFn<ExpandedState>
  // separate filters
  versionFilter: QueryFilter
  productFilter: QueryFilter
  // arguments of the table's own products and versions queries, for exports
  productArguments: QueryArguments & { featuredVersionOrder?: string[] }
  versionArguments: QueryArguments
  // combined filter strings (incl. slicer + entity-list selection) for the
  // column-summary stats queries
  columnStatsArgs: {
    projectName: string
    productFilter?: string
    versionFilter?: string
    taskFilter?: string
    folderFilter?: string
    representationFilter?: string
    folderIds?: string[]
    versionIds?: string[]
    productIds?: string[]
    latestPerFolder?: boolean
    featuredOnly?: string[]
    featuredOnlyEntityType?: string
  }
  // like columnStatsArgs but with the panel's own filter excluded — so slicer
  // value counts show each value's true population (no self-zeroing)
  getSlicerCountsArgs: (sliceType: string) => {
    projectName: string
    productFilter?: string
    versionFilter?: string
    taskFilter?: string
    folderFilter?: string
    representationFilter?: string
    folderIds?: string[]
    versionIds?: string[]
    productIds?: string[]
    latestPerFolder?: boolean
  }
  fieldStats: FieldStats[]
  groupFieldStats: FieldStats[]
  fieldStatsLoading: boolean
  fieldStatsError: unknown
  // data
  versionsTableData: TableRow[]
  versionsMap: VersionMap // root versions only
  groupedVersionsMap: VersionMap // grouped versions only
  childVersionsMap: VersionMap // child versions only
  allVersionsMap: VersionMap // all versions combined
  productsMap: ProductMap // all products
  entitiesMap: Map<string, VersionNodeExtended | ProductNodeExtended> // all versions and products
  hasNextPage: boolean | undefined
  fetchNextPage: (group?: string) => void
  // grouping
  groups: EntityGroup[]
  // loading
  isLoading: boolean
  isFetchingNextPage: boolean
  isFetchingGroupedVersions: boolean
  loadingProductVersions: Record<string, number> // product IDs to their version counts that are loading
  // links
  linksMap: Map<string, LinksTableData>
  loadingLinksEntityIds: Set<string>
  onLinkColumnsVisibleChange: (changes: Record<string, boolean>) => void
  onSyncData: OnSyncDataCallback
  // meta
  error: string | undefined
}

export type QueryArguments = {
  projectName: string
  folderIds: string[]
  versionIds?: string[]
  productIds?: string[]
  versionFilter?: string
  productFilter?: string
  taskFilter?: string
  folderFilter?: string
  representationFilter?: string
  sortBy?: string | string[]
  desc: boolean
  featuredOnly?: string[]
  featuredOnlyEntityType?: string
  latestPerFolder?: boolean
  hasReviewables?: boolean
  showComments?: boolean
  /** the search bar text */
  search?: string
}

interface VersionsDataProviderProps {
  projectName: string
  children: ReactNode
  modules: any
}

export const VersionsDataProvider: FC<VersionsDataProviderProps> = ({
  projectName,
  children,
  modules,
}) => {
  const dispatch = useAppDispatch()
  const { attribFields } = useProjectDataContext()
  const { getFolderIdsWithoutChildren, getChildFolderIds } = useProjectFoldersContext()
  const {
    filters,
    advancedFilter,
    showProducts,
    sorting,
    featuredVersionOrder,
    latestPerFolder,
    groupBy,
    columns,
    showGrid,
  } = useVPViewsContext()
  const { isLoadingViews: isLoadingViewSettings } = useViewsContext()

  // comments are the heaviest field to resolve, so only fetch them when the column is shown
  const showComments = useMemo(
    () => checkColumnVisibility(columns.columnVisibility || {}, 'comments'),
    [columns.columnVisibility],
  )

  const [expanded, setExpanded] = useState<ExpandedState>({})

  const {
    filters: filtersWithoutExtracted,
    featuredVersionFilter,
    hasReviewablesFilter,
  } = useMemo(() => {
    const FEATURED_VERSION_VALUES = FEATURED_VERSION_TYPES.map((type) => type.value)
    const result = extractFilters(filters, [
      {
        filterKey: 'version',
        valuesToExtract: FEATURED_VERSION_VALUES,
        resultKey: 'featuredVersionFilter',
      },
      {
        filterKey: 'hasReviewables',
        resultKey: 'hasReviewablesFilter',
        isBooleanFilter: true,
      },
    ])
    return {
      filters: result.filters,
      featuredVersionFilter: result.featuredVersionFilter as string[] | undefined,
      hasReviewablesFilter: result.hasReviewablesFilter as boolean | undefined,
    }
  }, [filters])

  // Separate the combined filters into one filter per entity scope
  const {
    version: versionFilter = EMPTY_FILTER,
    product: productFilter = EMPTY_FILTER,
    task: taskFilter = EMPTY_FILTER,
    folder: folderFilter = EMPTY_FILTER,
    representation: representationFilter = EMPTY_FILTER,
  } = useMemo(() => {
    return splitFiltersByScope(
      filtersWithoutExtracted,
      ['version', 'product', 'task', 'folder', 'representation'],
      { fallbackScope: 'version' },
    )
  }, [filtersWithoutExtracted])

  // The advanced filter per scope, merged into every filter built below
  const advancedFilters = useMemo(
    () =>
      splitAdvancedFilterByScope(
        advancedFilter,
        ['version', 'product', 'task', 'folder', 'representation'],
        'version',
      ),
    [advancedFilter],
  )

  const { updateExpanded, expandedIds } = useExpandedState({
    expanded,
    setExpanded,
  })

  // SLICER

  const {
    sliceSelections,
    sliceFilters,
    searchFolderIds,
    getCountsSearchFolderIds,
    isLicensePending,
  } = useSlicerPanelSelections(attribFields)
  const isLoadingViews = isLoadingViewSettings || isLicensePending

  // Separate slicer filters into different types
  const vpValidScopes: ('version' | 'product' | 'task' | 'folder')[] = [
    'version',
    'product',
    'task',
    'folder',
  ]
  const attribScopeMap = useMemo(
    () =>
      attribFields.reduce<Record<string, string>>((acc, field) => {
        const scope = vpValidScopes.find((s) => field.scope?.includes(s))
        if (scope) acc[`attrib.${field.name}`] = scope
        return acc
      }, {}),
    [attribFields],
  )

  const {
    version: slicerVersionFilters,
    product: slicerProductFilters,
    task: slicerTaskFilters,
    folder: slicerFolderFilters,
  } = useMemo(() => {
    return splitClientFiltersByScope(sliceFilters, vpValidScopes, {
      status: 'version',
      taskType: 'task',
      productType: 'product',
      assignees: 'task',
      author: 'version',
      folderType: 'folder',
      ...attribScopeMap,
    })
  }, [sliceFilters, attribScopeMap])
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

  // hold the fetch until the list ids resolve, otherwise the table shows the whole
  // project for a beat before narrowing
  const isLoadingSlicerData = isLoadingViews || isResolvingListIds

  // get selected folders from slicer
  const { selectedFolders: selectedSlicerFolderIds, folderScope } = useSelectedFolders({
    slices: sliceSelections,
    entityListFolderIds: entityIds.folderIds,
    getChildFolderIds,
    searchFolderIds,
  })
  const slicerFolderIds = useMemo(
    () => getFolderIdsWithoutChildren(selectedSlicerFolderIds),
    [selectedSlicerFolderIds, getFolderIdsWithoutChildren],
  )

  // list entities narrowed to the hierarchy panel's subtree
  const scopedVersionIds = useMemo(
    () => scopeIdsToFolders(entityIds.versionIds, parentMaps.versionFolderIds, folderScope),
    [entityIds.versionIds, parentMaps, folderScope],
  )
  const scopedProductIds = useMemo(
    () => scopeIdsToFolders(entityIds.productIds, parentMaps.productFolderIds, folderScope),
    [entityIds.productIds, parentMaps, folderScope],
  )
  const scopedTaskIds = useMemo(
    () => scopeIdsToFolders(rawEntityIds.taskIds, parentMaps.taskFolderIds, folderScope),
    [rawEntityIds.taskIds, parentMaps, folderScope],
  )

  // combine slicer filters with version/product filters
  const combinedVersionFilter = useQueryFilters({
    queryFilters: versionFilter,
    advancedFilter: advancedFilters.version,
    sliceFilters: slicerVersionFilters,
  })
  const combinedProductFilter = useQueryFilters({
    queryFilters: productFilter,
    advancedFilter: advancedFilters.product,
    sliceFilters: slicerProductFilters,
  })
  const combinedTaskFilter = useQueryFilters({
    queryFilters: taskFilter,
    advancedFilter: advancedFilters.task,
    sliceFilters: slicerTaskFilters,
  })
  // folder names stay filter conditions: products and versions have no folder text search
  const combinedFolderFilter = useQueryFilters({
    queryFilters: folderFilter,
    advancedFilter: advancedFilters.folder,
    sliceFilters: slicerFolderFilters,
  })
  // no slicer panel is representation scoped, so this is the filter bar's and the advanced
  // filter's conditions only, with the extension matched against the path in both
  const resolvedRepresentationFilter = useMemo(
    () => resolveExtensionFilter(representationFilter),
    [representationFilter],
  )
  const resolvedRepresentationAdvancedFilter = useMemo(
    () => advancedFilters.representation && resolveExtensionFilter(advancedFilters.representation),
    [advancedFilters.representation],
  )
  const combinedRepresentationFilter = useQueryFilters({
    queryFilters: resolvedRepresentationFilter,
    advancedFilter: resolvedRepresentationAdvancedFilter,
  })

  // When entity list has task IDs, merge them into the task filter
  const entityListTaskFilterString = useMemo(() => {
    if (!scopedTaskIds.length) return combinedTaskFilter.filterString

    const taskIdCondition = {
      key: 'id',
      operator: 'in',
      value: scopedTaskIds,
    }

    // nested, so an OR filter stays OR and is ANDed with the ids as a whole
    const existingFilter = combinedTaskFilter.filter
    return JSON.stringify({
      conditions: existingFilter?.conditions?.length
        ? [existingFilter, taskIdCondition]
        : [taskIdCondition],
      operator: 'and',
    })
  }, [scopedTaskIds, combinedTaskFilter.filter])

  // Slicer value counts: each panel's args exclude its OWN filter (so a selected
  // value keeps its siblings' true counts) but keep every other panel's filter
  // plus the hierarchy/entity-list ids — facet counts that match the filtered
  // table. With nothing selected all panels produce identical args, so their
  // stats queries collapse onto one shared cache entry.
  const getSlicerCountsArgs = useCallback(
    (sliceType: string) => {
      const otherSliceFilters = sliceFilters.filter((f) => f.id !== sliceType)
      const {
        version: otherVersionFilters,
        product: otherProductFilters,
        task: otherTaskFilters,
        folder: otherFolderFilters,
      } = splitClientFiltersByScope(otherSliceFilters, ['version', 'product', 'task', 'folder'], {
        status: 'version',
        taskType: 'task',
        productType: 'product',
        assignees: 'task',
        author: 'version',
        folderType: 'folder',
        ...attribScopeMap,
      })
      const countsVersionFilter = buildQueryFilters({
        queryFilters: versionFilter,
        advancedFilter: advancedFilters.version,
        sliceFilters: otherVersionFilters,
      })
      const countsProductFilter = buildQueryFilters({
        queryFilters: productFilter,
        advancedFilter: advancedFilters.product,
        sliceFilters: otherProductFilters,
      })
      const countsTaskFilter = buildQueryFilters({
        queryFilters: taskFilter,
        advancedFilter: advancedFilters.task,
        sliceFilters: otherTaskFilters,
      })
      const countsFolderFilter = buildQueryFilters({
        queryFilters: folderFilter,
        advancedFilter: advancedFilters.folder,
        sliceFilters: otherFolderFilters,
      })
      // a task-list panel narrows via task ids, like entityListTaskFilterString
      const countsTaskFilterString = scopedTaskIds.length
        ? JSON.stringify({
            conditions: [
              ...(countsTaskFilter.filter?.conditions?.length ? [countsTaskFilter.filter] : []),
              { key: 'id', operator: 'in', value: scopedTaskIds },
            ],
            operator: 'and',
          })
        : countsTaskFilter.filterString
      // a panel's own search leaving nothing must not zero its own counts
      const countsSearchFolderIds = getCountsSearchFolderIds(sliceType)
      const countsFolderIds =
        countsSearchFolderIds === searchFolderIds
          ? slicerFolderIds
          : getFolderIdsWithoutChildren(
              resolveSlicerFolders(
                sliceSelections,
                entityIds.folderIds,
                getChildFolderIds,
                countsSearchFolderIds,
              ).selectedFolders,
            )
      return {
        projectName,
        versionFilter: countsVersionFilter.filterString,
        productFilter: countsProductFilter.filterString,
        taskFilter: countsTaskFilterString,
        folderFilter: countsFolderFilter.filterString,
        representationFilter: combinedRepresentationFilter.filterString,
        folderIds: countsFolderIds.length ? countsFolderIds : undefined,
        versionIds: scopedVersionIds.length ? scopedVersionIds : undefined,
        productIds: scopedProductIds.length ? scopedProductIds : undefined,
        latestPerFolder,
        search: countsVersionFilter.search || undefined,
      }
    },
    [
      sliceFilters,
      attribScopeMap,
      versionFilter,
      productFilter,
      taskFilter,
      folderFilter,
      advancedFilters,
      combinedRepresentationFilter.filterString,
      projectName,
      slicerFolderIds,
      scopedVersionIds,
      scopedProductIds,
      scopedTaskIds,
      latestPerFolder,
      getCountsSearchFolderIds,
      searchFolderIds,
      sliceSelections,
      entityIds.folderIds,
      getChildFolderIds,
      getFolderIdsWithoutChildren,
    ],
  )

  // products can't be sorted by every key, so each entity type gets its own sort arguments
  const sortArgs = useMemo(() => {
    const resolve = (entityType: 'version' | 'product') =>
      buildSortArgs(
        sorting
          // saved views can hold a non-string sort id (e.g. from an older server); skip it instead of crashing
          .filter((sort) => typeof sort.id === 'string' && sort.id)
          .map((sort) => {
            const key =
              SORT_BY_FIELD_MAP[sort.id] ||
              getFolderAttribSortKey(sort.id) ||
              getColumnSortKey(sort.id, true, 'product')?.replace('attrib_', 'attrib.')
            const isExcluded = !!key && EXCLUDED_SORT_FIELDS[entityType].includes(key)
            return {
              key: isExcluded ? undefined : key,
              desc: sort.desc,
            }
          }),
      )
    return { version: resolve('version'), product: resolve('product') }
  }, [sorting])
  const queryArgs = useMemo(
    () => ({
      projectName,
      versionFilter: combinedVersionFilter.filterString,
      productFilter: combinedProductFilter.filterString,
      taskFilter: entityListTaskFilterString,
      folderFilter: combinedFolderFilter.filterString,
      representationFilter: combinedRepresentationFilter.filterString,
      folderIds: slicerFolderIds,
      versionIds: scopedVersionIds.length ? scopedVersionIds : undefined,
      productIds: scopedProductIds.length ? scopedProductIds : undefined,
      sortBy: sortArgs.version.sortBy,
      desc: sortArgs.version.desc,
      showComments,
      // the search bar text (unscoped, so it lands in the version filter)
      search: combinedVersionFilter.search || undefined,
    }),
    [
      projectName,
      combinedVersionFilter.filterString,
      combinedProductFilter.filterString,
      entityListTaskFilterString,
      combinedFolderFilter.filterString,
      combinedRepresentationFilter.filterString,
      slicerFolderIds,
      scopedVersionIds,
      scopedProductIds,
      sortArgs,
      showComments,
      combinedVersionFilter.search,
    ],
  )

  const {
    fieldStats,
    groupFieldStats,
    fieldStatsLoading,
    fieldStatsError,
    productStatsArgs,
    versionStatsArgs,
    isProductStatsUninitialized,
    isVersionStatsUninitialized,
  } = useVPColumnStats({
    productFilter: combinedProductFilter.filterString,
    versionFilter: combinedVersionFilter.filterString,
    taskFilter: entityListTaskFilterString,
    folderFilter: combinedFolderFilter.filterString,
    representationFilter: combinedRepresentationFilter.filterString,
    folderIds: slicerFolderIds.length ? slicerFolderIds : undefined,
    versionIds: scopedVersionIds.length ? scopedVersionIds : undefined,
    productIds: scopedProductIds.length ? scopedProductIds : undefined,
    featuredOnly: featuredVersionFilter,
    featuredOnlyEntityType: featuredVersionFilter?.length ? 'product' : undefined,
    latestPerFolder,
    hasReviewables: hasReviewablesFilter,
    showProducts,
    search: combinedVersionFilter.search || undefined,
  })

  const resolveEntityArguments = useCallback(
    (entityType: 'version' | 'product'): QueryArguments => {
      const modifiedFeaturedVersionOrder = featuredVersionOrder?.length
        ? featuredVersionOrder
        : DEFAULT_FEATURED_ORDER

      const { versionIds, productIds, ...restQueryArgs } = queryArgs
      const args: any = {
        ...restQueryArgs,
        ...sortArgs[entityType],
      }

      if (entityType === 'version') {
        if (versionIds) {
          args.versionIds = versionIds
          args.folderIds = []
        } else if (productIds) {
          args.productIds = productIds
          args.folderIds = []
        }
      }
      if (entityType === 'product' && productIds) {
        args.productIds = productIds
        args.folderIds = []
      }

      if (entityType === 'product') {
        if (featuredVersionFilter) {
          // is there a version type filter, use that instead
          args.featuredVersionOrder = featuredVersionFilter
        } else {
          args.featuredVersionOrder = modifiedFeaturedVersionOrder
        }
      }

      if (entityType === 'version') {
        args.featuredOnly = featuredVersionFilter
        args.featuredOnlyEntityType = featuredVersionFilter?.length ? 'product' : undefined
        args.latestPerFolder = latestPerFolder

        if (hasReviewablesFilter !== undefined) {
          args.hasReviewables = hasReviewablesFilter
        }
      }

      return args
    },
    [
      queryArgs,
      sortArgs,
      featuredVersionOrder,
      featuredVersionFilter,
      latestPerFolder,
      hasReviewablesFilter,
    ],
  )

  const productArguments = useMemo(
    () => resolveEntityArguments('product'),
    [resolveEntityArguments],
  )

  const versionArguments = useMemo(
    () => resolveEntityArguments('version'),
    [resolveEntityArguments],
  )

  // what the table shows, for addon slots: the values the queries below are built from
  const groupByDesc = columns.groupBy?.desc ?? false
  const hasTableStateConsumers = useTableStateConsumers()
  const tableState = useMemo<ProjectTableState | undefined>(() => {
    if (!hasTableStateConsumers) return undefined
    const versionArgs: VersionQueryArgs = {
      featuredOnly: featuredVersionFilter?.length
        ? (featuredVersionFilter as VersionQueryArgs['featuredOnly'])
        : undefined,
      latestPerFolder: latestPerFolder || undefined,
      hasReviewables: hasReviewablesFilter,
    }
    // the versions query uses version ids over product ids when a list panel gives both
    const versionIds = nonEmptyIds(scopedVersionIds)
    const ids = {
      task: nonEmptyIds(scopedTaskIds),
      product: versionIds ? undefined : nonEmptyIds(scopedProductIds),
      version: versionIds,
    }
    return {
      entityType: 'version',
      filters: toTableStateFilters({
        version: combinedVersionFilter.filter,
        product: combinedProductFilter.filter,
        task: combinedTaskFilter.filter,
        folder: combinedFolderFilter.filter,
        representation: combinedRepresentationFilter.filter,
      }),
      // the queries send the selected roots and the server adds their descendants
      folderIds: nonEmptyIds(getChildFolderIds(selectedSlicerFolderIds, true)),
      ids: ids.task || ids.product || ids.version ? ids : undefined,
      showHierarchy: !!showProducts,
      groupBy: groupBy ? { id: groupBy, desc: groupByDesc } : undefined,
      queryArgs: Object.values(versionArgs).some((value) => value !== undefined)
        ? { version: versionArgs }
        : undefined,
    }
  }, [
    hasTableStateConsumers,
    combinedVersionFilter.filter,
    combinedProductFilter.filter,
    combinedTaskFilter.filter,
    combinedFolderFilter.filter,
    combinedRepresentationFilter.filter,
    selectedSlicerFolderIds,
    getChildFolderIds,
    scopedTaskIds,
    scopedProductIds,
    scopedVersionIds,
    showProducts,
    groupBy,
    groupByDesc,
    featuredVersionFilter,
    latestPerFolder,
    hasReviewablesFilter,
  ])

  // QUERY: Get all products when showing products
  const {
    data: productsData,
    hasNextPage: productsHasNextPage,
    fetchNextPage: productsFetchNextPage,
    isFetchingNextPage: productsIsFetchingNextPage,
    isFetching: isFetchingProducts,
    isLoading: isLoadingProducts,
    isUninitialized: isProductsUninitialized,
    error: productsError,
  } = useGetProductsInfiniteQuery(productArguments, {
    skip: !showProducts || isLoadingSlicerData,
    initialPageParam: {
      cursor: '',
      desc: sortArgs.product.desc,
    },
  })

  // QUERY: Get all versions when not showing products
  const {
    data: versionsData,
    hasNextPage: versionsHasNextPage,
    fetchNextPage: versionsFetchNextPage,
    isFetchingNextPage: versionsIsFetchingNextPage,
    isFetching: isFetchingVersions,
    isLoading: isLoadingVersions,
    isUninitialized: isVersionsUninitialized,
    error: versionsError,
  } = useGetVersionsInfiniteQuery(versionArguments, {
    skip: showProducts || isLoadingSlicerData,
    initialPageParam: {
      cursor: '',
      desc: sortArgs.version.desc,
    },
  })

  const {
    groups,
    versions: groupedVersions,
    incrementPageCount: incrementGroupPage,
    isFetching: isFetchingGroupedVersions,
    isLoadingGroups,
    isUninitialized: isGroupedVersionsUninitialized,
    queryArgs: groupedVersionsArgs,
  } = useVersionsGroupBy({
    projectName,
    versionFilters: combinedVersionFilter.combinedFilters,
    taskFilters: combinedTaskFilter.combinedFilters,
    folderFilters: combinedFolderFilter.combinedFilters,
    folderFilter: combinedFolderFilter.filterString,
    folderIds: slicerFolderIds,
    modules,
    versionArguments,
    expanded,
  })

  const isLoadingQueryArgs = useQueryArgumentChangeLoading(
    { ...queryArgs, featuredVersionOrder },
    isFetchingProducts || isFetchingVersions || isLoadingSlicerData,
  )
  // switching grouping keeps the query args, so cover the source that just became active
  const isLoadingTable =
    isLoadingQueryArgs ||
    (groupBy ? isLoadingGroups : showProducts ? isLoadingProducts : isLoadingVersions)

  // Dynamic pagination based on showProducts
  const hasNextPage = showProducts ? productsHasNextPage : versionsHasNextPage
  const fetchNextPage = showProducts ? productsFetchNextPage : versionsFetchNextPage
  const isFetchingNextPage = showProducts ? productsIsFetchingNextPage : versionsIsFetchingNextPage

  const versions = useMemo(() => flattenInfiniteVersionsData(versionsData), [versionsData])
  const products = useMemo(() => flattenInfiniteProductsData(productsData), [productsData])

  const childVersionsArgs = {
    projectName: versionArguments.projectName,
    productIds: expandedIds,
    versionFilter: combinedVersionFilter.filterString,
    folderFilter: combinedFolderFilter.filterString,
    representationFilter: versionArguments.representationFilter,
    sortBy: versionArguments.sortBy,
    desc: versionArguments.desc,
    featuredOnly: versionArguments.featuredOnly,
    featuredOnlyEntityType: versionArguments.featuredOnlyEntityType,
    latestPerFolder: versionArguments.latestPerFolder,
    hasReviewables: versionArguments.hasReviewables,
    showComments,
  }

  // QUERY: get child versions for expanded products
  const {
    data: { versions: childVersions = [], errors: childVersionsErrors } = {},
    error: childVersionsError,
    isFetching: isFetchingChildren,
    isLoading: isLoadingChildren,
    isUninitialized: isChildrenUninitialized,
  } = useGetVersionsByProductsQuery(childVersionsArgs, {
    skip: !showProducts || isLoadingSlicerData,
  })

  const isLoadingChildVersions = useQueryArgumentChangeLoading(
    childVersionsArgs,
    isFetchingChildren || isLoadingChildren,
  )

  // Efficiently build all maps in a single pass using util
  let {
    versionsMap,
    childVersionsMap,
    allVersionsMap,
    productsMap,
    entitiesMap,
    groupedVersionsMap,
  } = useMemo(
    () => buildVPMaps(versions, childVersions, products, groupedVersions),
    [versions, childVersions, groupedVersions, products],
  )

  if (groupBy) {
    versionsMap = groupedVersionsMap
    entitiesMap = groupedVersionsMap
  }

  // loaded version rows: grouped, children of expanded products, or the flat list
  const isProductsTree = showProducts && !groupBy
  const rowVersionsMap = isProductsTree ? childVersionsMap : versionsMap
  const rowProductsMap = isProductsTree ? productsMap : undefined

  const { linksMap, loadingLinksEntityIds, onLinkColumnsVisibleChange, ...links } = useVPLinks({
    projectName,
    showGrid,
    skip: isLoadingSlicerData,
    versionsMap: rowVersionsMap,
    productsMap: rowProductsMap,
    entitiesMap,
  })

  // Determine which products are currently loading versions
  const loadingProductVersions = useMemo(() => {
    return determineLoadingVP({
      childVersions,
      expandedProductIds: expandedIds,
      productsMap,
      hasFiltersApplied: (filters.conditions?.length || 0) > 0 || !!advancedFilter,
      isLoading: isLoadingChildVersions,
    })
  }, [childVersions, expandedIds, productsMap, isLoadingChildVersions, filters, advancedFilter])

  const loadingProductVersionsFinished = useMemo(() => {
    // Return array of product IDs that have finished loading
    if (!expandedIds) return []

    // Products that have been fetched and are no longer fetching
    const finishedProducts = expandedIds.filter(
      (id) => !loadingProductVersions[id] && !isFetchingChildren,
    )

    return finishedProducts
  }, [expandedIds, loadingProductVersions, isFetchingChildren])

  const versionsTableData = useBuildVersionsTableData({
    rootVersionsMap: versionsMap,
    childVersionsMap,
    productsMap,
    showProducts,
    isFetchingNextPage,
    hasNextPage,
    loadingProductVersions,
    loadingProductVersionsFinished,
    childVersionsErrors,
    linksMap,
  })

  const error = showProducts
    ? getQueryErrorMessage(productsError)
    : getQueryErrorMessage(versionsError)

  // Track shown errors to avoid duplicate toasts
  const shownErrorsRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    const errors = [
      getQueryErrorMessage(productsError),
      getQueryErrorMessage(versionsError),
      getQueryErrorMessage(childVersionsError),
    ].filter(Boolean) as string[]

    errors.forEach((errorMsg) => {
      if (errorMsg && !shownErrorsRef.current.has(errorMsg)) {
        toast.error(errorMsg)
        shownErrorsRef.current.add(errorMsg)
      }
    })
  }, [productsError, versionsError, childVersionsError])

  const handleFetchNextPage = (group?: string) => {
    // check there is a next page
    if (!hasNextPage) return
    // check there aren't any errors
    if (error) return

    if (group) {
      if (!isFetchingGroupedVersions) incrementGroupPage(group)
    } else {
      fetchNextPage()
    }
  }

  const onSyncData: OnSyncDataCallback = async () => {
    const queriesToRefresh: { endpointName: string; args: unknown }[] = []

    if (showProducts && !isProductsUninitialized) {
      queriesToRefresh.push({ endpointName: 'getProductsInfinite', args: productArguments })
    }
    if (!showProducts && !isVersionsUninitialized) {
      queriesToRefresh.push({ endpointName: 'getVersionsInfinite', args: versionArguments })
    }
    if (!isChildrenUninitialized) {
      queriesToRefresh.push({ endpointName: 'getVersionsByProducts', args: childVersionsArgs })
    }
    if (!isGroupedVersionsUninitialized) {
      queriesToRefresh.push({
        endpointName: 'getGroupedVersionsList',
        args: groupedVersionsArgs,
      })
    }
    if (!isProductStatsUninitialized) {
      queriesToRefresh.push({ endpointName: 'GetProductsColumnStats', args: productStatsArgs })
    }
    if (!isVersionStatsUninitialized) {
      queriesToRefresh.push({ endpointName: 'GetVersionsColumnStats', args: versionStatsArgs })
    }
    for (const { isUninitialized, args } of links.linkQueries) {
      if (!isUninitialized) queriesToRefresh.push({ endpointName: 'getEntityLinks', args })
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
      dispatch(refreshListsMembership(projectName)),
    ])

    await dispatch(refreshOtherActiveQueriesOf(queriesToRefresh))
  }

  const value: VersionsDataContextValue = {
    versionFilter,
    productFilter,
    productArguments,
    versionArguments,
    columnStatsArgs: {
      projectName,
      productFilter: combinedProductFilter.filterString,
      versionFilter: combinedVersionFilter.filterString,
      taskFilter: entityListTaskFilterString,
      folderFilter: combinedFolderFilter.filterString,
      representationFilter: combinedRepresentationFilter.filterString,
      // empty array means "match nothing" backend-side — omit when no slice
      folderIds: slicerFolderIds.length ? slicerFolderIds : undefined,
      versionIds: scopedVersionIds.length ? scopedVersionIds : undefined,
      productIds: scopedProductIds.length ? scopedProductIds : undefined,
      featuredOnly: versionStatsArgs.featuredOnly,
      featuredOnlyEntityType: versionStatsArgs.featuredOnlyEntityType,
      latestPerFolder: versionStatsArgs.latestPerFolder,
    },
    getSlicerCountsArgs,
    fieldStats,
    groupFieldStats,
    fieldStatsLoading,
    fieldStatsError,
    // expanded
    expanded,
    setExpanded,
    updateExpanded,
    // data
    versionsTableData,
    versionsMap,
    groupedVersionsMap,
    childVersionsMap,
    allVersionsMap,
    productsMap,
    entitiesMap: links.entitiesMap,
    hasNextPage,
    fetchNextPage: handleFetchNextPage,
    // grouping
    groups,
    // loading
    isLoading: isLoadingTable,
    isFetchingNextPage,
    isFetchingGroupedVersions,
    loadingProductVersions,
    onSyncData,
    // links
    linksMap,
    loadingLinksEntityIds,
    onLinkColumnsVisibleChange,
    // meta
    error,
  }

  return (
    <VersionsDataContext.Provider value={value}>
      <ProjectTableStateContext.Provider value={tableState}>
        {children}
      </ProjectTableStateContext.Provider>
    </VersionsDataContext.Provider>
  )
}
