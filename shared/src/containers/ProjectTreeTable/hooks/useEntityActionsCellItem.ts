import { useCallback } from 'react'
import { useProjectContext } from '@shared/context'
import {
  useEntityActionsMenuItems,
  type ActionsMenuEntity,
} from '@shared/containers/Actions/useEntityActionsMenuItems'
import type { ContextMenuItemConstructor } from './useCellContextMenu'
import { getMenuCells } from '../utils/getMenuCells'

/** "Open with", "Review" and "Actions" of the selected entities in the cells' right-click menu. */
export const useEntityActionsCellItem = (): ContextMenuItemConstructor => {
  const { projectName } = useProjectContext()
  const buildActionsItems = useEntityActionsMenuItems()

  return useCallback<ContextMenuItemConstructor>(
    (_e, cell, selectedCells, meta) =>
      buildActionsItems(
        getMenuCells(cell, selectedCells, meta).map(({ entityId, entityType, data }) => {
          const types = data as
            | {
                folderType?: string
                taskType?: string
                productType?: string
                hasReviewables?: boolean
              }
            | undefined
          const subTypes: Record<string, string | undefined> = {
            folder: types?.folderType,
            task: types?.taskType,
            product: types?.productType,
          }
          return {
            id: entityId,
            projectName,
            entityType: entityType as ActionsMenuEntity['entityType'],
            subType: subTypes[entityType as string],
            hasReviewables: types?.hasReviewables,
          }
        }),
      ),
    [buildActionsItems, projectName],
  )
}
