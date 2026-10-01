import { FC, useCallback, useEffect, useMemo } from 'react'
import { Button } from '@ynput/ayon-react-components'
import {
  parseCellId,
  ROW_SELECTION_COLUMN_ID,
  useProjectTableContext,
  useSelectionCellsContext,
} from '@shared/containers/ProjectTreeTable'
import { shouldBlockShortcuts } from '@shared/util'
import { useEntityListsContext } from '../context'
import { ListEntityType } from './NewListDialog/NewListDialog'
import {
  ListEntityInput,
  isOpenInReviewShortcut,
  OPEN_IN_REVIEW_SHORTCUT_LABEL,
} from '../hooks/useBuildListMenuItems'

type ReviewSelection = {
  entityType?: ListEntityType
  entities: ListEntityInput[]
  // why the selection can't be opened, shown as the tooltip
  reason?: string
}

// Toolbar button + Ctrl+Space shortcut that opens the selected table rows/cards in the review tool
// as a temporary (unnamed) session. Products resolve to their featured version.
const OpenSelectionInReviewButton: FC = () => {
  const { hasReviewAddon, openReviewSession } = useEntityListsContext()
  const { selectedCells } = useSelectionCellsContext()
  const { getEntityById } = useProjectTableContext()

  // prefer body-cell selection, fall back to checkbox/row selection (same as the table actions)
  const selectedRowIds = useMemo(() => {
    const cellRows = new Set<string>()
    const checkedRows = new Set<string>()
    selectedCells.forEach((cellId) => {
      const { rowId, colId } = parseCellId(cellId) || {}
      if (!rowId) return
      if (colId === ROW_SELECTION_COLUMN_ID) checkedRows.add(rowId)
      else cellRows.add(rowId)
    })
    return [...(cellRows.size ? cellRows : checkedRows)]
  }, [selectedCells])

  const selection = useMemo<ReviewSelection>(() => {
    const entities: ListEntityInput[] = []
    let entityType: ListEntityType | undefined

    for (const rowId of selectedRowIds) {
      const entity = getEntityById(rowId) as any
      if (!entity) continue

      let item: ListEntityInput | undefined
      if (entity.entityType === 'folder' || entity.entityType === 'task') {
        item = { entityId: entity.id, entityType: entity.entityType }
      } else if (entity.entityType === 'version') {
        item = { entityId: entity.id, entityType: 'version', hasReviewables: entity.hasReviewables }
      } else if (entity.entityType === 'product' && entity.featuredVersion?.id) {
        item = {
          entityId: entity.featuredVersion.id,
          entityType: 'version',
          hasReviewables: entity.featuredVersion.hasReviewables,
        }
      }
      if (!item || entities.some((e) => e.entityId === item.entityId)) continue

      if (entityType && entityType !== item.entityType) {
        return { entities: [], reason: 'Select only one entity type to open in review' }
      }
      entityType = item.entityType as ListEntityType
      entities.push(item)
    }

    if (!entities.length) return { entities, reason: 'Select items to open in review' }
    if (entities.some((e) => e.hasReviewables === false)) {
      return { entities: [], reason: 'All selected versions need a reviewable' }
    }
    return { entityType, entities }
  }, [selectedRowIds, getEntityById])

  const canOpen = !!selection.entityType && selection.entities.length > 0

  const handleOpen = useCallback(() => {
    if (!selection.entityType || !selection.entities.length) return
    openReviewSession(selection.entityType, selection.entities)
  }, [selection, openReviewSession])

  useEffect(() => {
    if (!hasReviewAddon) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpenInReviewShortcut(e) || e.repeat) return
      if (shouldBlockShortcuts(e) || (e.target as HTMLElement)?.isContentEditable) return
      e.preventDefault()
      handleOpen()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [hasReviewAddon, handleOpen])

  if (!hasReviewAddon) return null

  return (
    <Button
      icon="subscriptions"
      onClick={handleOpen}
      disabled={!canOpen}
      data-tooltip={canOpen ? 'Open selection in review' : selection.reason}
      data-shortcut={OPEN_IN_REVIEW_SHORTCUT_LABEL}
      style={{ flexShrink: 0 }}
    />
  )
}

export default OpenSelectionInReviewButton
