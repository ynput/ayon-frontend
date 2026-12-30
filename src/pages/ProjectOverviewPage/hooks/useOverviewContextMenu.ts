import { useOptionalVersionUploadContext } from '@shared/components'
import { useOptionalEntityListsContext } from '@pages/ProjectListsPage/context'
import {
  ContextMenuItemConstructor,
  ContextMenuItemConstructors,
  TableCellContextData,
  useAddonEntityMenuItems,
  useColumnSettingsContext,
  useEntityActionsCellItem,
} from '@shared/containers/ProjectTreeTable'
import { useCallback } from 'react'
import { toast } from 'react-toastify'
import { useProjectFoldersContext } from '@shared/context'
import { OpenMoveDialog } from '@shared/containers/MoveEntityDialog'
import type { ProjectTableState } from '@ynput/ayon-addon'

type OverviewContextMenuProps = {
  openMoveDialog: OpenMoveDialog
  tableState?: ProjectTableState
}

const useOverviewContextMenu = ({ openMoveDialog, tableState }: OverviewContextMenuProps) => {
  //   groupBy
  const { updateGroupBy } = useColumnSettingsContext()
  // lists data; absent in an addon's EntityTable, which has a menu of its own
  const menuItemsAddToList = useOptionalEntityListsContext()?.menuItems

  const { folders } = useProjectFoldersContext()
  // items addons contribute (entityMenuItem slot): `top` first, the rest above delete
  const addonTopItems = useAddonEntityMenuItems('overview', 'top', tableState)
  const addonItems = useAddonEntityMenuItems('overview', 'bottom', tableState)
  const actionsItem = useEntityActionsCellItem({ hasReviewMenu: true })

  // right click on a group header to un group the tasks
  const unGroupTasksItem: ContextMenuItemConstructor = useCallback(
    (_e, cell) => ({
      id: 'ungroup-tasks',
      label: `Ungroup`,
      icon: 'splitscreen',
      command: () => updateGroupBy(undefined),
      hidden: !cell.isGroup,
    }),
    [updateGroupBy],
  )

  const onOpenVersionUpload = useOptionalVersionUploadContext()?.onOpenVersionUpload
  const handleVersionUpload = (cell: TableCellContextData) => {
    const folderId = cell.entityType === 'folder' ? cell.entityId : cell.parentId || ''
    const taskId = cell.entityType === 'task' ? cell.entityId : ''

    if (folderId) {
      onOpenVersionUpload?.({ folderId, taskId })
    } else {
      toast.error('No folder selected for version upload')
    }
  }

  const uploadVersionItem: ContextMenuItemConstructor = (_e, cell) => ({
    id: 'upload-version',
    label: 'Upload version',
    icon: 'upload',
    command: () => handleVersionUpload(cell),
  })

  const moveItem: ContextMenuItemConstructor = (_e, cell, selectedCells) => {
    // Get all selected entity data for multi-selection support
    const selectedEntities = selectedCells
      .filter((cellData) => cellData.entityType === 'folder' || cellData.entityType === 'task')
      .map((cellData) => ({
        entityId: cellData.entityId,
        entityType: cellData.entityType as 'folder' | 'task',
        currentParentId: cellData.parentId,
      }))

    // If no valid entities in selection, fall back to current cell
    const entitiesToMove =
      selectedEntities.length > 0
        ? selectedEntities
        : cell.entityType === 'folder' || cell.entityType === 'task'
        ? [
            {
              entityId: cell.entityId,
              entityType: cell.entityType,
              currentParentId: cell.parentId,
            },
          ]
        : []

    // Check if any folders have versions (published content) - they should not be movable
    const hasUnmovableFolders = entitiesToMove.some((entity) => {
      if (entity.entityType === 'folder') {
        const folderData = folders.find((folder) => folder.id === entity.entityId)
        return folderData?.hasVersions
      }
      return false
    })

    const label =
      entitiesToMove.length > 1
        ? (() => {
            const folders = entitiesToMove.filter((e) => e.entityType === 'folder').length
            const tasks = entitiesToMove.filter((e) => e.entityType === 'task').length

            if (folders > 0 && tasks > 0) {
              return `Move ${folders} folder${folders > 1 ? 's' : ''} and ${tasks} task${
                tasks > 1 ? 's' : ''
              }`
            } else if (folders > 0) {
              return `Move ${folders} folder${folders > 1 ? 's' : ''}`
            } else {
              return `Move ${tasks} task${tasks > 1 ? 's' : ''}`
            }
          })()
        : 'Move'

    return {
      id: 'move-entity',
      label,
      icon: 'drive_file_move',
      command: () => {
        if (entitiesToMove.length === 1) {
          // Single entity move
          openMoveDialog(entitiesToMove[0])
        } else if (entitiesToMove.length > 1) {
          // Multi-entity move
          openMoveDialog({ entities: entitiesToMove })
        }
      },
      hidden: entitiesToMove.length === 0,
      disabled: hasUnmovableFolders,
    }
  }

  // sections: clipboard, view, edit, lists and files, create; addon items and Delete get their own
  const contextMenuItems: ContextMenuItemConstructors = [
    addonTopItems,
    'copy-paste',
    'separator',
    'show-details',
    'open-viewer',
    actionsItem,
    'expand-collapse',
    unGroupTasksItem,
    'separator',
    'rename',
    'inherit',
    moveItem,
    'separator',
    ...(menuItemsAddToList ? [menuItemsAddToList()] : []),
    'export',
    uploadVersionItem,
    'separator',
    'create-folder',
    'create-task',
    addonItems,
    'delete',
  ]

  return contextMenuItems
}

export default useOverviewContextMenu
