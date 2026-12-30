import { useCallback } from 'react'
import { useProjectContext } from '@shared/context'
import {
  useEntityActionsMenuItem,
  type ActionsMenuEntity,
  type ActionsMenuOptions,
} from '@shared/containers/Actions/useEntityActionsMenuItem'
import type { ContextMenuItemConstructor } from './useCellContextMenu'
import { getMenuCells } from '../utils/getMenuCells'

/** The web actions of the selected entities in the cells' right-click menu ("Actions"). */
export const useEntityActionsCellItem = ({
  hasReviewMenu,
}: ActionsMenuOptions = {}): ContextMenuItemConstructor => {
  const { projectName } = useProjectContext()
  const buildActionsItem = useEntityActionsMenuItem()

  return useCallback<ContextMenuItemConstructor>(
    (_e, cell, selectedCells, meta) =>
      buildActionsItem(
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
    [buildActionsItem, projectName, hasReviewMenu],
  )
}
