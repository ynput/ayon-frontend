// Opens the folder of a list item (the shot of a review's version) on the Products or Overview page:
// the folder selected, with its details open
import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProjectContext, useURIContext } from '@shared/context'
import type { CommandEvent } from '@shared/containers/ContextMenu'
import type { ContextMenuItemConstructor } from '@shared/containers/ProjectTreeTable'
import type { EntityListItemWithLinks } from './useGetListItemsData'
import { extractFolderId } from './useBuildListItemsTableData'

export type FolderPage = 'products' | 'overview'

// the link entityUrl (@ynput/ayon-addon) makes for an entity, on either page
const getFolderUrl = (projectName: string, folderId: string, page: FolderPage) =>
  `/projects/${encodeURIComponent(projectName)}/${page}?${new URLSearchParams({
    project: projectName,
    type: 'folder',
    id: folderId,
  })}`

const useOpenListItemFolder = () => {
  const { projectName } = useProjectContext()
  const navigate = useNavigate()
  const { setUri } = useURIContext()

  const openFolder = useCallback(
    (folderId: string, page: FolderPage, newTab: boolean) => {
      const url = getFolderUrl(projectName, folderId, page)
      if (newTab) {
        window.open(url, '_blank')
        return
      }
      // the page opens the uri's entity (the one in the details panel here) over the link's
      setUri('')
      navigate(url)
    },
    [projectName, navigate, setUri],
  )

  const openFolderMenuItems: ContextMenuItemConstructor = (_e, cell) => {
    const item = cell.data as EntityListItemWithLinks | undefined
    const folderId = item && extractFolderId(item, item.entityType)
    if (!folderId || cell.isGroup) return undefined

    const menuItem = (label: string, icon: string, page: FolderPage) => ({
      label,
      icon,
      // a real link, so a middle click opens it in a new tab
      href: getFolderUrl(projectName, folderId, page),
      command: ({ originalEvent: e }: CommandEvent) =>
        openFolder(folderId, page, e.metaKey || e.ctrlKey),
    })
    return [
      menuItem('Open in Products', 'layers', 'products'),
      menuItem('Open in Overview', 'account_tree', 'overview'),
    ]
  }

  return { openFolder, openFolderMenuItems }
}

export default useOpenListItemFolder
