import { useMemo } from 'react'
import { type OperationResponseModel } from '@shared/api'
import {
  getCellId,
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

      // open the parents and theirs, so the new rows are in the table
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

      if (!stayOpen) {
        const newSelection = new Set<string>()
        for (const op of ops) {
          if (op.entityId && op.entityType === 'folder') {
            newSelection.add(getCellId(op.entityId, 'name'))
          }
        }
        if (newSelection.size) {
          selectionContext.setSelectedCells(newSelection)
          selectionContext.setFocusedCellId(newSelection.values().next().value || null)
        }
      }
    },
    [onNewEntities, parentFolderIds, projectTableContext, selectionContext, getParentFolderIds],
  )

  return <NewEntity {...props} onNewEntities={handleNewEntities} />
}
