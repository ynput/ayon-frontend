// The items addons contribute to a "more" menu of the details panel, as the panel's tools: the
// panel's own (detailsPanel.menuItem) and the Activity header's (activityFeed.headerItem).
import { useMemo } from 'react'
import { navigate, prefetchPiece } from '@ynput/ayon-addon'
import type { Contribution, SlotMap } from '@ynput/ayon-addon'
import { contributionTags, menuItemsAt } from '@ynput/ayon-addon/host'
import type { PanelTool } from '@shared/components/TabbedPanel'
import { activateContribution } from '@shared/components/AddonLayout/addonDialogStore'
import { isDetailsPipPage } from '../../DetailsPanelFloating/detailsPip'

type MoreMenuSlot = 'detailsPanel.menuItem' | 'activityFeed.headerItem'

// addon items are a section of their own
const section = (items: PanelTool[]): PanelTool[] =>
  items.length ? [{ divider: true }, ...items, { divider: true }] : []

/**
 * `pinned`: buttons before the menu. `top` and `bottom`: menu sections, first in the menu and after
 * its own items. `context` is what the items' code gets.
 */
export const useAddonMenuTools = <S extends MoreMenuSlot>(
  contributions: readonly Contribution<S>[],
  context: SlotMap[S]['context'],
) => {
  const { entityType } = context

  return useMemo(() => {
    const items = (contributions as readonly Contribution<MoreMenuSlot>[]).filter(
      (item) =>
        // workfiles are not in the details panel addons know: only items that name them
        (item.entityTypes?.length
          ? item.entityTypes.includes(entityType)
          : entityType !== 'workfile') &&
        // the picture-in-picture window has no dialog outlet
        !(item.dialog && isDetailsPipPage()),
    )
    // the items draw from their descriptions; their code loads on hover, or when the menu opens
    const toTool = (item: Contribution<MoreMenuSlot>): PanelTool => ({
      id: item.key,
      label: item.label,
      icon: item.icon ?? '',
      pinned: item.pinned,
      onClick: () =>
        'to' in item && item.to
          ? navigate(item.to)
          : activateContribution(item as Contribution<S>, context),
      onPrefetch: () => prefetchPiece(item.dialog || item.run),
      buttonProps: { 'data-addon-item': item.key, ...contributionTags(item) },
    })
    const pinned = items.filter((item) => item.pinned)
    const inMenu = items.filter((item) => !item.pinned)
    return {
      pinned: [...menuItemsAt(pinned, 'top'), ...menuItemsAt(pinned, 'bottom')].map(toTool),
      top: section(menuItemsAt(inMenu, 'top').map(toTool)),
      bottom: section(menuItemsAt(inMenu, 'bottom').map(toTool)),
    }
  }, [contributions, entityType, context])
}
