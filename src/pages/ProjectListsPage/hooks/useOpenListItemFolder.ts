import { entityUrl } from '@ynput/ayon-addon'
// Opens the folder of a list item (the shot of a review's version) on the Products or Overview page:
// the folder selected, with its details open
import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProjectContext } from '@shared/context'
import { ENTITY_LINK_STATE } from '@shared/util'
import type { CommandEvent } from '@shared/containers/ContextMenu'
import {
  ENTITY_COLUMN_IDS,
  useDetailsPanelEntityContext,
  type ContextMenuItemConstructor,
} from '@shared/containers/ProjectTreeTable'
import type { EntityListItemWithLinks } from './useGetListItemsData'
import { extractFolderId } from './useBuildListItemsTableData'

export type FolderPage = 'products' | 'overview'

const useOpenListItemFolder = () => {
  const { projectName } = useProjectContext()
  const navigate = useNavigate()
  const { clearSelectedEntity, setSelectedEntity } = useDetailsPanelEntityContext()

  const getFolderLink = useCallback(
    (folderId: string, page: FolderPage) => {
      const href = entityUrl({ projectName, entityType: 'folder', id: folderId }, { page })
      if (!href) return
      return {
        href,
        showDetails: () => setSelectedEntity({ entityId: folderId, entityType: 'folder' }),
        command: ({ originalEvent: e }: Pick<CommandEvent, 'originalEvent'>) => {
          if (e.metaKey || e.ctrlKey) return window.open(href, '_blank')
          clearSelectedEntity()
          navigate(href, { state: ENTITY_LINK_STATE })
        },
      }
    },
    [projectName, navigate, clearSelectedEntity, setSelectedEntity],
  )

  const openFolderMenuItems: ContextMenuItemConstructor = (_e, cell) => {
    const item = cell.data as EntityListItemWithLinks | undefined
    if (!item) return undefined
    const folderCell = cell.columnId === ENTITY_COLUMN_IDS.folder
    const folderId =
      folderCell && item.entityType === 'folder'
        ? item.parentId ?? item.folderId
        : extractFolderId(item, item.entityType)
    if (!folderId || cell.isGroup) return undefined

    return [
      {
        label: 'Open in products',
        shortcut: folderCell ? 'Double click name' : undefined,
        icon: 'open_in_new',
        ...getFolderLink(folderId, 'products'),
      },
      { label: 'Open in overview', icon: 'open_in_new', ...getFolderLink(folderId, 'overview') },
    ]
  }

  return { getFolderLink, openFolderMenuItems }
}

export default useOpenListItemFolder
