import {
  FolderListItem,
  GetSearchedEntitiesLinksArgs,
  SearchEntityLink,
  useGetSearchedEntitiesLinksInfiniteQuery,
} from '@shared/api'
import { useProjectContext } from '@shared/context'
import { useHierarchyTable } from '@shared/hooks/useHierarchyTable'
import { useMemo } from 'react'
import { PickerEntityType, PickerSearch } from '../EntityPickerDialog'
import {
  buildEntityPickerTableData,
  buildFolderPickerTableData,
  EntityAnatomy,
  entityHierarchies,
} from '../util'
import type { SimpleTableRow } from '@shared/containers/SimpleTable/SimpleTable.types'
import { filterBySearchQuery } from '@shared/util/searchTerms'

export type EntityQueryResult = {
  data: (SearchEntityLink | FolderListItem)[]
  table: SimpleTableRow[]
  isLoading: boolean
  isFetchingNextPage?: boolean
  hasNextPage?: boolean
  fetchNextPage?: () => void
  error?: string
}

export type EntityPickerDataReturn = {
  folder: EntityQueryResult
  task: EntityQueryResult
  product: EntityQueryResult
  version: EntityQueryResult
  representation: EntityQueryResult
  workfile: EntityQueryResult
}

interface useGetEntityPickerDataProps {
  projectName: string
  entityType?: PickerEntityType // which entity type we are picking for, none to browse the project
  search: PickerSearch
  selection: Record<PickerEntityType, string[]>
  reviewablesOnly?: boolean // hide products and versions without reviewables
  includeTask?: boolean // fetch task names for products and versions
}

export const useGetEntityPickerData = ({
  projectName,
  entityType,
  search,
  selection,
  reviewablesOnly,
  includeTask,
}: useGetEntityPickerDataProps): EntityPickerDataReturn => {
  const entityDependencies = entityType ? entityHierarchies[entityType] : []
  // browsing: a column loads once its parent is selected, like the folders of a file browser
  const isBrowsing = !entityType

  // Get project data
  const project = useProjectContext()
  // convert flat list to table rows for the table
  const {
    data: hierarchTable,
    folders: foldersDataRaw,
    isFetching: isLoadingFolders,
  } = useHierarchyTable({
    projectName,
    folderTypes: project?.folderTypes || [],
    includeColors: true,
    includeThumbnails: true,
  })

  const foldersData = useMemo(
    () =>
      filterBySearchQuery(foldersDataRaw, search.folder ?? '', (folder) =>
        [folder.name, folder.label, folder.path].join(' '),
      ),
    [foldersDataRaw, search.folder],
  )

  //   create flat filtered data when searching on folders
  const foldersTable = useMemo(
    () =>
      search.folder
        ? buildFolderPickerTableData(foldersData, projectName, project?.folderTypes || [])
        : hierarchTable,

    [foldersData, hierarchTable, search.folder, project, projectName],
  )

  const folder: EntityQueryResult = {
    data: foldersData,
    table: foldersTable,
    isLoading: isLoadingFolders,
  }

  //   if there is a selection on the parent we user that, otherwise we use all parent ids of parent data
  const getParentIds = (parentType: PickerEntityType, parentData: { id: string }[] = []) => {
    const parentSelection = selection[parentType]
    if (parentSelection?.length > 0) {
      return parentSelection
    } else if (parentData) {
      return parentData.map((entity) => entity.id)
    } else {
      return undefined
    }
  }

  // false would ask the server for entities *without* reviewables, so the filter is either true or absent
  const reviewableOptions = { includeTask, hasReviewables: reviewablesOnly || undefined }

  const task = useGetEntityTypeData(
    projectName,
    'task',
    search.task,
    isBrowsing ? !selection.folder?.length : !entityDependencies.includes('task'),
    getParentIds(entityHierarchies['task'][entityHierarchies['task'].length - 2], foldersData),
    project?.taskTypes,
  )
  const product = useGetEntityTypeData(
    projectName,
    'product',
    search.product,
    isBrowsing ? !selection.folder?.length : !entityDependencies.includes('product'),
    getParentIds(
      entityHierarchies['product'][entityHierarchies['product'].length - 2],
      folder.data,
    ),
    project?.productTypes,
    reviewableOptions,
  )
  const version = useGetEntityTypeData(
    projectName,
    'version',
    search.version,
    isBrowsing ? !selection.product?.length : !entityDependencies.includes('version'),
    getParentIds(
      entityHierarchies['version'][entityHierarchies['version'].length - 2],
      product.data,
    ),
    undefined,
    reviewableOptions,
  )
  const representation = useGetEntityTypeData(
    projectName,
    'representation',
    search.representation,
    !entityDependencies.includes('representation'),
    getParentIds(
      entityHierarchies['representation'][entityHierarchies['representation'].length - 2],
      version.data,
    ),
  )
  const workfile = useGetEntityTypeData(
    projectName,
    'workfile',
    search.workfile,
    !entityDependencies.includes('workfile'),
    getParentIds(
      entityHierarchies['workfile'][entityHierarchies['workfile'].length - 2],
      task.data,
    ),
  )

  return {
    folder,
    task,
    product,
    version,
    representation,
    workfile,
  }
}

type EntityTypeDataOptions = Pick<GetSearchedEntitiesLinksArgs, 'includeTask' | 'hasReviewables'>

const useGetEntityTypeData = (
  projectName: string,
  entityType: PickerEntityType,
  search: string | undefined,
  skip: boolean,
  parentIds?: string[],
  anatomies?: EntityAnatomy[],
  { includeTask, hasReviewables }: EntityTypeDataOptions = {},
) => {
  const { data, isFetching, hasNextPage, fetchNextPage, isFetchingNextPage, error } =
    useGetSearchedEntitiesLinksInfiniteQuery(
      {
        projectName,
        entityType,
        search,
        parentIds,
        hasReviewables,
        includeTask,
      },
      // skip if this is folder hierarchy (we already have the folders) or if we're waiting for parent selection
      {
        skip: skip,
      },
    )

  // Flatten all entities from all pages
  const entities = useMemo(() => {
    return data?.pages.flatMap((page) => page.entities) || []
  }, [data])

  //   convert to table rows
  const table = useMemo(
    () => buildEntityPickerTableData(entities, projectName, anatomies),
    [entities, projectName, anatomies],
  )

  return {
    data: entities,
    table: table,
    isLoading: isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    error: error as string,
  }
}
