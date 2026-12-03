import type { PageMeta } from '@ynput/ayon-addon'
import type { DeclaredSidebarGroup } from '@ynput/ayon-addon/host'
import type { NavLinkItem } from '@containers/header/AppNavLinks'
import { DEFAULT_ADDON_ICON, SCHEDULE_ITEM, type KnownPlacement } from './knownPages'
import type { InspectorTags, NavItem } from './types'

/** An addon page (contribution, legacy keyword module or classic iframe addon) and its tab. */
export interface PageEntry {
  /** the item id when the page gets an item of its own */
  id: string
  /** the addon, for its group ids */
  addon?: string
  tab: NavLinkItem
  /** the page's contribution, for the sidebar group it joins: only addon pages have one */
  meta?: Pick<PageMeta, 'group'>
  /** the slot inspector's tags */
  tags?: InspectorTags
}

/** A declared group's item: `group:<addon>/<addon>` for `<addon>`, `group:<addon>/<name>` for more. */
export const groupItemId = (groupId: string) =>
  `group:${groupId.includes('/') ? groupId : `${groupId}/${groupId}`}`

type ItemFields = Omit<NavItem, 'tabs' | 'tags'>

/**
 * Turns addon pages into sidebar items, in the pages' order. A page that names a group (`group`)
 * is a tab of its item: `overview` is `main`, `schedule` AYON's Schedule item, any other a group an
 * addon declared (`groups`). Its tabs: the owner's pages first, the others after, each in the
 * pages' order. A page without a group goes where `known` puts its module, else gets an item of
 * its own, as does a page whose group no addon declares.
 */
export const placePages = (
  main: NavItem,
  entries: PageEntry[],
  known: Record<string, KnownPlacement>,
  groups: readonly DeclaredSidebarGroup[] = [],
): NavItem[] => {
  const items: NavItem[] = []
  // by item id: an addon's group and AYON's table of known pages give one item the same id
  const grouped = new Map<string, { item: NavItem; tabs: { tab: NavLinkItem; own: boolean }[] }>()

  const join = (fields: ItemFields, owner: string | undefined, { addon, tab, tags }: PageEntry) => {
    const own = !owner || addon === owner
    const group = grouped.get(fields.id)
    if (group) {
      group.tabs.push({ tab, own })
      return
    }
    // at the first page's place, with its inspector tags
    const item: NavItem = { ...fields, tabs: [], tags }
    grouped.set(fields.id, { item, tabs: [{ tab, own }] })
    items.push(item)
  }

  for (const entry of entries) {
    const { id, addon, tab, meta, tags } = entry
    const groupId = meta?.group

    if (groupId !== undefined) {
      if (groupId === 'overview') {
        main.tabs.push(tab)
        continue
      }
      if (groupId === 'schedule') {
        join(SCHEDULE_ITEM, undefined, entry)
        continue
      }
      const declared = groups.find((group) => group.id === groupId)
      if (declared) {
        join(
          {
            id: groupItemId(declared.id),
            label: declared.title,
            icon: declared.icon || DEFAULT_ADDON_ICON,
            section: declared.section || 'other',
            order: declared.order,
          },
          declared.owner.name,
          entry,
        )
        continue
      }
      // a group no addon declares (yet): the page's own item, as for a page without one
      items.push({
        id,
        label: tab.name || id,
        icon: DEFAULT_ADDON_ICON,
        section: 'other',
        tabs: [tab],
        tags,
      })
      continue
    }

    // pages that name no group: where AYON knows their module goes
    const placement: KnownPlacement | undefined = known[tab.module ?? '']
    const knownGroup =
      placement?.group && placement.group.addon === (addon ?? placement.group.addon)
        ? placement.group
        : undefined
    if (knownGroup) {
      join(
        {
          id: `group:${knownGroup.addon}/${knownGroup.id}`,
          label: knownGroup.title,
          icon: placement?.icon || DEFAULT_ADDON_ICON,
          section: placement?.section || 'other',
          order: placement?.order,
        },
        undefined,
        entry,
      )
      continue
    }

    items.push({
      id,
      label: placement?.label || tab.name || id,
      icon: placement?.icon || DEFAULT_ADDON_ICON,
      section: placement?.section || 'other',
      order: placement?.order,
      // a renamed item's one tab takes the same name
      tabs: [placement?.label ? { ...tab, name: placement.label } : tab],
      tags,
    })
  }

  // the owner's pages first, then other addons', each in the pages' order
  for (const { item, tabs } of grouped.values()) {
    item.tabs = [...tabs.filter((t) => t.own), ...tabs.filter((t) => !t.own)].map(({ tab }) => tab)
  }
  return items
}
