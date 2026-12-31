import { useCallback } from 'react'
import { ContextMenuItemConstructor } from '@shared/containers/ProjectTreeTable/hooks/useCellContextMenu'
import { EntityList } from '@shared/api'

export type ListSubMenuItem = {
  id: string
  label: string
  icon?: string
  command?: () => void
  items?: ListSubMenuItem[]
  disabled?: boolean
  hidden?: boolean
}

export type ListEntityInput = {
  entityId: string
  entityType: string | undefined
  hasReviewables?: boolean
}

interface UseBuildListMenuItemsProps {
  openAddToListDialog: (
    entityType: string,
    entities: ListEntityInput[],
    opts?: { isReview?: boolean; listFilter?: (list: EntityList) => boolean },
  ) => void
}

export const useBuildListMenuItems = ({ openAddToListDialog }: UseBuildListMenuItemsProps) => {
  // Direct "Add to list" action that opens the add-to-list dialog instead of a nested submenu
  const buildAddToListItem = useCallback(
    (
      entityType: string,
      entities: ListEntityInput[],
      label?: string,
      filter?: (item: ListSubMenuItem) => boolean,
    ): ListSubMenuItem => ({
      id: 'add-to-list',
      label: label || 'Add to list',
      icon: 'list_alt_add',
      command: () =>
        openAddToListDialog(entityType, entities, {
          listFilter: filter ? (list) => filter({ id: list.id, label: list.label }) : undefined,
        }),
    }),
    [openAddToListDialog],
  )

  const menuItems = useCallback(
    (filter?: (item: ListSubMenuItem) => boolean): ContextMenuItemConstructor =>
      (_e, cell, selected, _meta) => {
        if (cell.isGroup) return []

        const isMultipleEntityTypes = selected.some(
          (item) => item.entityType !== selected[0].entityType,
        )

        if (isMultipleEntityTypes) {
          return [buildAddToListItem(selected[0].entityType as string, selected, undefined, filter)]
        } else if (cell.entityType === 'folder' || cell.entityType === 'task') {
          return buildAddToListItem(cell.entityType, selected, undefined, filter)
        } else if (cell.entityType === 'product') {
          // if the product has a featured version, only allow adding that version to lists
          // @ts-expect-error - featuredVersion is not supported in typings
          if (cell.data?.featuredVersion?.id) {
            // @ts-expect-error - featuredVersion is not supported in typings
            const versionEntity = { entityId: cell.data.featuredVersion.id, entityType: 'version' }
            // @ts-expect-error - featuredVersion is not supported in typings
            const label = `Add to list (${cell.data.featuredVersion.name})`
            return buildAddToListItem('version', [versionEntity], label, filter)
          }
          // a product with no featured version can't be added: products aren't a valid list type
          return [{ id: 'add-to-list', label: 'Add to list', icon: 'list_alt_add', disabled: true }]
        } else if (cell.entityType === 'version') {
          // Cells expose hasReviewables on .data — propagate so addToList + UI gating can consume it
          const selectedWithReviewable: ListEntityInput[] = selected.map((s) => ({
            entityId: s.entityId,
            entityType: s.entityType,
            hasReviewables: (s.data as any)?.hasReviewables,
          }))
          return buildAddToListItem('version', selectedWithReviewable, undefined, filter)
        }

        return []
      },
    [buildAddToListItem],
  )

  return {
    buildAddToListItem,
    menuItems,
  }
}
