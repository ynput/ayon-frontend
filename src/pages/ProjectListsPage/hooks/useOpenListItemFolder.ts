import { entityUrl } from '@ynput/ayon-addon'
// Opens the folder of a list item (the shot of a review's version) on the Products or Overview page:
// the folder selected, with its details open
import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProjectContext } from '@shared/context'
import { ENTITY_LINK_STATE } from '@shared/util'
import type { CommandEvent } from '@shared/containers/ContextMenu'
import {
  useDetailsPanelEntityContext,
  type ContextMenuItemConstructor,
} from '@shared/containers/ProjectTreeTable'
import type { EntityListItemWithLinks } from './useGetListItemsData'
import { extractFolderId } from './useBuildListItemsTableData'

export type FolderPage = 'products' | 'overview'

const useOpenListItemFolder = () => {
  const { projectName } = useProjectContext()
  const navigate = useNavigate()
  const { clearSelectedEntity } = useDetailsPanelEntityContext()

  const getFolderLink = useCallback(
    (folderId: string, page: FolderPage) => {
      const href = entityUrl({ projectName, entityType: 'folder', id: folderId }, { page })
      if (!href) return
      return {
        href,
        command: ({ originalEvent: e }: Pick<CommandEvent, 'originalEvent'>) => {
          if (e.metaKey || e.ctrlKey) return window.open(href, '_blank')
          clearSelectedEntity()
          navigate(href, { state: ENTITY_LINK_STATE })
        },
      }
    },
    [projectName, navigate, clearSelectedEntity],
  )

  const openFolderMenuItems: ContextMenuItemConstructor = (_e, cell) => {
    const item = cell.data as EntityListItemWithLinks | undefined
    const folderId = item && extractFolderId(item, item.entityType)
    if (!folderId || cell.isGroup) return undefined

    return [
      { label: 'Open in products', icon: 'open_in_new', ...getFolderLink(folderId, 'products') },
      { label: 'Open in overview', icon: 'open_in_new', ...getFolderLink(folderId, 'overview') },
    ]
  }

  return { getFolderLink, openFolderMenuItems }
}

export default useOpenListItemFolder
