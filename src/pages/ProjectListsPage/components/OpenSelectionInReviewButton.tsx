import { FC, useCallback, useEffect, useMemo } from 'react'
import { Button } from '@ynput/ayon-react-components'
import { useProjectTableContext, useSelectedRowsContext } from '@shared/containers/ProjectTreeTable'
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

// Toolbar button + Ctrl+Space shortcut that opens the selected table rows in the review tool
// as a temporary (unnamed) session. Products resolve to their featured version.
const OpenSelectionInReviewButton: FC = () => {
  const { hasReviewAddon, openReviewSession } = useEntityListsContext()
  const { selectedRows } = useSelectedRowsContext()
  const { getEntityById } = useProjectTableContext()

  const selection = useMemo<ReviewSelection>(() => {
    const entities: ListEntityInput[] = []
    let entityType: ListEntityType | undefined

    for (const rowId of selectedRows) {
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
  }, [selectedRows, getEntityById])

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
