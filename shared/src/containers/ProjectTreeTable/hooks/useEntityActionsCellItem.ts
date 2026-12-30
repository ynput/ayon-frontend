import { useCallback } from 'react'
import { useProjectContext } from '@shared/context'
import {
  useEntityActionsMenuItems,
  type ActionsMenuEntity,
  type ActionsMenuOptions,
} from '@shared/containers/Actions/useEntityActionsMenuItems'
import type { ContextMenuItemConstructor } from './useCellContextMenu'
import { getMenuCells } from '../utils/getMenuCells'

/** The web actions of the selected entities in the cells' right-click menu ("Actions"). */
export const useEntityActionsCellItem = ({
  hasReviewMenu,
}: ActionsMenuOptions = {}): ContextMenuItemConstructor => {
  const { projectName } = useProjectContext()
  const buildActionsItems = useEntityActionsMenuItems()

  return useCallback<ContextMenuItemConstructor>(
    (_e, cell, selectedCells, meta) =>
      buildActionsItems(
        getMenuCells(cell, selectedCells, meta).map(({ entityId, entityType, data }) => {
          const types = data as
            | { folderType?: string; taskType?: string; productType?: string }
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
          }
        }),
        { hasReviewMenu },
      ),
    [buildActionsItems, projectName, hasReviewMenu],
  )
}
