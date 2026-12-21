// create table data for the hierarchy
import type { SimpleTableRow } from '@shared/containers/SimpleTable/SimpleTable.types'
import type { FolderType, FolderListItem } from '@shared/api'
import { useCallback, useMemo } from 'react'
import { useProjectFoldersContext } from '@shared/context'
import { getEntityThumbnailUrl } from '@shared/util'

type Props = {
  projectName: string | null
  folderTypes: FolderType[]
  includeColors?: boolean
  includeThumbnails?: boolean
}

export const useHierarchyTable = ({
  projectName,
  folderTypes,
  includeColors = false,
  includeThumbnails = false,
}: Props) => {
  const { folders, isLoading } = useProjectFoldersContext()

  const getFolderIcon = (type: string) => {
    const folderType = folderTypes.find((folderType) => folderType.name === type)
    return folderType?.icon || 'folder'
  }

  const getFolderColor = (type: string) => {
    if (!includeColors) return undefined
    const folderType = folderTypes.find((folderType) => folderType.name === type)
    return folderType?.color
  }

  const getFolderThumbnail = (folder: FolderListItem) => {
    if (!includeThumbnails || !projectName) return null
    return getEntityThumbnailUrl({
      projectName,
      entityType: 'folder',
      entityId: folder.id,
      thumbnailHash: folder.thumbnailHash,
    })
  }

  const folderToTableRow = (folder: FolderListItem): Omit<SimpleTableRow, 'subRows'> => ({
    id: folder.id,
    parentId: folder.parentId,
    name: folder.name,
    label: folder.label || folder.name,
    icon: getFolderIcon(folder.folderType),
    iconColor: getFolderColor(folder.folderType),
    img: getFolderThumbnail(folder),
    data: {
      id: folder.id,
      name: folder.name,
      label: folder.label || folder.name,
      subType: folder.folderType,
      path: folder.path,
      parents: folder.parents,
      // the slicer filters the tree by these and sorts it by a folder attribute
      status: folder.status,
      tags: folder.tags,
      attrib: folder.attrib,
    },
  })

  const createDataTree = <T extends FolderListItem>(
    items: T[],
    elementId: keyof T = 'id' as keyof T,
    parentId: keyof T = 'parentId' as keyof T,
  ): SimpleTableRow[] => {
    // Use Map instead of Object.create(null)
    const hashTable = new Map<string, SimpleTableRow>()
    const dataTree: SimpleTableRow[] = []

    // sort folders by name
    const sortedItems = [...items].sort((a, b) =>
      (a.label || a.name).localeCompare(b.label || b.name),
    )

    // Single pass to create base rows and store in Map
    for (let i = 0; i < sortedItems.length; i++) {
      const item = sortedItems[i]
      const id = item[elementId] as string
      const row: SimpleTableRow = {
        ...folderToTableRow(item),
        subRows: [],
      }
      hashTable.set(id, row)
    }

    // Single pass to build relationships
    for (let i = 0; i < sortedItems.length; i++) {
      const item = sortedItems[i]
      const id = item[elementId] as string
      const parentValue = item[parentId] as string
      const row = hashTable.get(id)!

      if (parentValue) {
        const parentRow = hashTable.get(parentValue)
        if (parentRow) {
          parentRow.subRows.push(row)
        }
      } else {
        dataTree.push(row)
      }
    }

    // ancestor labels, so search can match a child by its parent path
    const stack: SimpleTableRow[] = []
    for (const row of hashTable.values()) {
      if (!row.parentId || !hashTable.has(row.parentId)) stack.push(row)
    }
    while (stack.length) {
      const row = stack.pop()!
      // siblings share one array
      const childParents = [...(row.parents ?? []), row.label || '']
      for (const child of row.subRows) {
        child.parents = childParents
        stack.push(child)
      }
    }

    return dataTree
  }

  const tableData: SimpleTableRow[] = useMemo(() => {
    if (!folders.length || isLoading) return []

    const rows = createDataTree(folders)

    return rows
  }, [folders, folderTypes, isLoading, includeThumbnails, projectName])

  const getHierarchyData = useCallback(async () => {
    return tableData
  }, [tableData])

  return {
    data: tableData,
    folders,
    getData: getHierarchyData,
    isFetching: isLoading,
  }
}
