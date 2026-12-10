import { useMemo } from 'react'
import { type OperationResponseModel } from '@shared/api'
import {
  getCellId,
  ROW_SELECTION_COLUMN_ID,
  useOptionalProjectTableContext,
  useOptionalSelectionCellsContext,
} from '@shared/containers/ProjectTreeTable'
import { NewEntity, type NewEntityProps } from '@shared/containers/NewEntity'
import { useNewEntityContext } from '@shared/containers/NewEntity'
import { useProjectFoldersContext } from '@shared/context'

export const ProjectNewEntityHost = ({ onNewEntities, ...props }: NewEntityProps) => {
  const projectTableContext = useOptionalProjectTableContext()
  const selectionContext = useOptionalSelectionCellsContext()
  const { parentFolderIds } = useNewEntityContext()
  const { getParentFolderIds } = useProjectFoldersContext()

  const handleNewEntities = useMemo(
    () => (ops: OperationResponseModel[], stayOpen: boolean, createdInFolderIds: string[]) => {
      onNewEntities?.(ops, stayOpen, createdInFolderIds)
      if (!projectTableContext || !selectionContext) return

      // explicit parents (context menu) or the folders resolved from the selection (toolbar "Create")
      const parentIds = parentFolderIds ?? createdInFolderIds

      // open the parents and their parents, so the new rows are in the table
      const { expanded, setExpanded } = projectTableContext
      if (parentIds.length && expanded && typeof expanded !== 'boolean') {
        const nextExpanded = { ...expanded }
        for (const parentId of parentIds) {
          for (const folderId of [parentId, ...getParentFolderIds(parentId)]) {
            nextExpanded[folderId] = true
          }
        }
        setExpanded(nextExpanded)
      }

      // select the new rows, which shows them in the details panel. Not while the dialog stays open
      // to create more: the selection is where those are created
      if (!stayOpen) {
        const newSelection = new Set<string>()
        let focusedCellId: string | null = null
        for (const op of ops) {
          if (op.entityId && (op.entityType === 'folder' || op.entityType === 'task')) {
            focusedCellId ??= getCellId(op.entityId, 'name')
            newSelection.add(getCellId(op.entityId, 'name'))
            // the row selection is what the details panel shows
            newSelection.add(getCellId(op.entityId, ROW_SELECTION_COLUMN_ID))
          }
        }
        if (newSelection.size) {
          selectionContext.setSelectedCells(newSelection)
          selectionContext.setFocusedCellId(focusedCellId)
        }
      }
    },
    [onNewEntities, parentFolderIds, projectTableContext, selectionContext, getParentFolderIds],
  )

  return <NewEntity {...props} onNewEntities={handleNewEntities} />
}
