import { useCallback } from 'react'
import { prefetchPiece, useContributions } from '@ynput/ayon-addon'
import type {
  EntityRef,
  MenuItemPosition,
  ProjectTablePage,
  ProjectTableState,
} from '@ynput/ayon-addon'
import { contributionTags, isExample, menuItemsAt } from '@ynput/ayon-addon/host'
import { useProjectContext } from '@shared/context'
import type { ContextMenuItemConstructor } from './useCellContextMenu'
import { appliesToPage } from '../addonColumns/addonColumnsHelpers'
import { menuSection } from '@shared/components/Menu/menuSections'
import { activateContribution } from '@shared/components/AddonLayout/addonDialogStore'

/**
 * Items addons contribute to the cells' right-click menu (entityMenuItem slot, @ynput/ayon-addon),
 * as one constructor a page adds to its contextMenuItems: the `top` ones first in the list, the
 * `bottom` ones (default) right before 'delete'. The items draw from their descriptions; `run` or
 * `dialog` starts loading when the menu opens. `tableState`: what the table shows (Overview,
 * Products). The items are tagged for the slot inspector.
 */
export const useAddonEntityMenuItems = (
  page: ProjectTablePage,
  position: MenuItemPosition = 'bottom',
  tableState?: ProjectTableState,
): ContextMenuItemConstructor => {
  const { contributions } = useContributions('entityMenuItem')
  const { projectName } = useProjectContext()

  return useCallback<ContextMenuItemConstructor>(
    (_e, cell, selectedCells, meta) => {
      const items = menuItemsAt(contributions, position).filter((item) => appliesToPage(item, page))
      if (!items.length) return undefined

      // like the built-in items: the selected cells (not row checkboxes), else the selected rows,
      // else the clicked cell; each entity once (several cells of a row are one entity)
      const selectedCellIds = new Set(meta.selectedCells)
      const cells = selectedCells.filter((selected) => selectedCellIds.has(selected.cellId))
      const source = cells.length ? cells : selectedCells.length ? selectedCells : [cell]
      const entities = new Map<string, EntityRef>()
      for (const selected of source) {
        const { entityId, entityType, isGroup, data } = selected
        if (isGroup || !entityId || !entityType || entityType === 'unknown') continue
        const entityData = data as { name?: string; label?: string | null } | undefined
        entities.set(`${entityType}:${entityId}`, {
          id: entityId,
          entityType,
          projectName,
          name: entityData?.name,
          label: entityData?.label || undefined,
        })
      }
      const selection = [...entities.values()]
      // the slot's example (Show slots) shows on any cell
      const shown = selection.length ? items : items.filter(isExample)
      if (!shown.length) return undefined

      const context = { projectName, page, entities: selection, tableState }
      // addon items are a section of their own
      const menuItems = shown
        .filter(
          (item) =>
            (item.selection !== 'single' || selection.length === 1) &&
            (!item.entityTypes?.length ||
              selection.every((entity) => item.entityTypes!.includes(entity.entityType))),
        )
        .map((item) => {
          prefetchPiece(item.dialog || item.run)
          return {
            id: item.key,
            label: item.label,
            icon: item.icon,
            shortcut: item.shortcut,
            command: () => activateContribution(item, context),
            ...contributionTags(item),
          }
        })
      return menuSection(menuItems)
    },
    [contributions, projectName, page, tableState],
  )
}
