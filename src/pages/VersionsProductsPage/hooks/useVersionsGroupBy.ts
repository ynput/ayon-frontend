import {
  GetGroupedVersionsListArgs,
  QueryFilter,
  useGetGroupedVersionsListQuery,
} from '@shared/api'
import { TableGroupBy, useProjectDataContext } from '@shared/containers'
import {
  ProjectTableModulesType,
  useGetEntityGroups,
  useGroupedPagination,
  useQueryArgumentChangeLoading,
} from '@shared/hooks'
import { getGroupByDataType } from '@shared/util'
import { useMemo } from 'react'
import { useVPViewsContext } from '../context/vp-views'
import type { QueryArguments } from '../context/vp-data'
import {
  isGroupId,
  GROUP_BY_ID,
} from '@shared/containers/ProjectTreeTable/hooks/useBuildGroupByTableData'
import { getGroupQueries } from '@shared/containers/ProjectTreeTable/utils/getGroupQueries'
import { ExpandedState } from '@tanstack/react-table'

type Props = {
  projectName: string
  versionFilters: QueryFilter
  taskFilters: QueryFilter
  folderFilters: QueryFilter
  folderFilter?: string
  folderIds?: string[]
  modules: ProjectTableModulesType
  versionArguments: QueryArguments
  expanded: ExpandedState
}

const useVersionsGroupBy = ({
  projectName,
  versionFilters,
  taskFilters,
  folderFilters,
  folderFilter,
  folderIds,
  modules,
  versionArguments,
  expanded,
}: Props) => {
  const { attribFields } = useProjectDataContext()
  const { isLoading: isLoadingModules } = modules

  const { groupBy: groupById, columns } = useVPViewsContext()

  const groupBy: TableGroupBy | undefined = useMemo(
    () =>
      groupById
        ? {
            id: groupById,
            desc: columns.groupBy?.desc ?? false,
          }
        : undefined,
    [groupById, columns.groupBy?.desc],
  )

  // GET GROUPING
  const { groups, isLoading: isLoadingGroups } = useGetEntityGroups({
    groupBy,
    projectName,
    entityType: 'version',
    folderIds,
  })

  const { pageCounts: groupPageCounts, incrementPageCount } = useGroupedPagination({
    groups,
  })

  // for grouped versions, we fetch all versions for each group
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

  // taskType and folderId are not version columns, so their groups filter the related entity
  const groupFilterSource = useMemo<{
    filters: QueryFilter
    filterKey: string
    conditionKey?: string
  }>(() => {
    if (groupById === 'taskType') return { filters: taskFilters, filterKey: 'taskFilter' }
    if (groupById === 'folderId')
      return { filters: folderFilters, filterKey: 'folderFilter', conditionKey: 'id' }
    return { filters: versionFilters, filterKey: 'versionFilter' }
  }, [groupById, taskFilters, folderFilters, versionFilters])

  const groupFilters: GetGroupedVersionsListArgs['groups'] = useMemo(() => {
    if (!groupBy || !groups.length) return []

    const allGroupFilters = getGroupQueries({
      groups,
      filters: groupFilterSource.filters,
      groupBy,
      groupPageCounts,
      dataType: groupByDataType,
      conditionKey: groupFilterSource.conditionKey,
    })

    // Only fetch versions for groups that are expanded
    return allGroupFilters.filter((group) => expandedGroupValues.includes(group.value))
  }, [
    groupBy,
    groups,
    groupPageCounts,
    groupByDataType,
    groupFilterSource,
    expandedGroupValues,
  ])

  const queryArgs = {
    groups: groupFilters, // special groups argument that also include version filters
    groupFilterKey: groupFilterSource.filterKey,
    projectName: versionArguments.projectName,
    productFilter: versionArguments.productFilter,
    taskFilter: versionArguments.taskFilter,
    folderFilter,
    representationFilter: versionArguments.representationFilter,
    versionFilter: versionArguments.versionFilter,
    sortBy: versionArguments.sortBy,
    desc: versionArguments.desc,
    folderIds: versionArguments.folderIds,
    versionIds: versionArguments.versionIds,
    productIds: versionArguments.productIds,
    featuredOnly: versionArguments.featuredOnly,
    featuredOnlyEntityType: versionArguments.featuredOnlyEntityType,
    latestPerFolder: versionArguments.latestPerFolder,
    hasReviewables: versionArguments.hasReviewables,
    // the attributes the table shows
    versionAttribNames: versionArguments.versionAttribNames,
    taskAttribNames: versionArguments.taskAttribNames,
    withTaskAttrib: versionArguments.withTaskAttrib,
    productParentAttribNames: versionArguments.productParentAttribNames,
    withProductAttrib: versionArguments.withProductAttrib,
    folderAttribNames: versionArguments.folderAttribNames,
    withFolderAttrib: versionArguments.withFolderAttrib,
  }

  const {
    data: { versions = [] } = {},
    isFetching: isFetchingGroups,
    refetch: refetchGroupedVersions,
    isUninitialized: isUninitializedGroupedVersions,
  } = useGetGroupedVersionsListQuery(queryArgs, {
    skip: !groupBy || !groupFilters.length || isLoadingModules,
  })

  const isLoading = useQueryArgumentChangeLoading(queryArgs, isFetchingGroups)

  // Sort groups client-side based on desc value since API doesn't support it
  const sortedGroups = useMemo(() => {
    if (!groupBy?.desc || groups.length === 0) return groups

    const sorted = [...groups].reverse()
    return sorted
  }, [groups, groupBy?.desc])

  return {
    groups: sortedGroups,
    versions,
    isLoading,
    isLoadingGroups,
    isFetching: isFetchingGroups,
    refetch: refetchGroupedVersions,
    isUninitialized: isUninitializedGroupedVersions,
    queryArgs,
    incrementPageCount,
  }
}

export default useVersionsGroupBy
