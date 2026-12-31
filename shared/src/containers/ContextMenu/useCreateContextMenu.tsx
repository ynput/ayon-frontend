import { useCallback, useContext, useMemo, MouseEvent, RefObject } from 'react'
import ContextMenuItem, { ContextMenuItemProps } from './ContextMenuItem'
import type { ContextMenuModelItem } from './ContextMenuPopup'
import { useContextMenu } from './context/context-menu'
import type { PowerpackContextType, PowerpackFeature } from '@shared/context'
import { PowerpackContext } from '@shared/context/powerpack/PowerpackContextInstance'
import { isMenuDivider, tidyMenuSections } from '@shared/components/Menu/menuSections'

// Extend the item type based on the ContextMenuItemProps
export interface ContextMenuItemType extends Omit<ContextMenuItemProps, 'contextMenuRef'> {
  items?: ContextMenuItemType[]
  template?: React.ReactNode
  submenu?: ContextMenuModelItem['submenu']
  [key: string]: any
}

// an item left out by a condition is skipped
type MaybeItem = ContextMenuItemType | null | undefined | false

// This is used to create submenus
const addTemplateToItems = (
  items: ContextMenuItemType[],
  ref: RefObject<{ hide: () => void }>,
  power: {
    powerLicense?: boolean
    setPowerpackDialog?: (feature: PowerpackFeature | null) => void
  },
): ContextMenuItemType[] => {
  return tidyMenuSections(items).map((item) => {
    // a divider is the context menu's own line, not an item
    if (isMenuDivider(item)) return { separator: true }
    const newItem: ContextMenuItemType = {
      ...item,
      template: (
        <ContextMenuItem
          key={item.label}
          contextMenuRef={ref}
          {...item}
          powerLicense={power.powerLicense}
          onPowerClick={power.setPowerpackDialog}
        />
      ),
    }
    if (newItem.items) {
      newItem.items = addTemplateToItems(newItem.items, ref, power)
    }
    return newItem
  })
}

type UseCreateContextReturn = [
  (e: MouseEvent, newItems?: MaybeItem[]) => void,
  () => void,
  boolean,
  RefObject<{ hide: () => void }>,
]

export const useCreateContextMenu = (
  menuList: ContextMenuItemType[] = [],
  powerConfig?: Pick<PowerpackContextType, 'powerLicense' | 'setPowerpackDialog'>,
): UseCreateContextReturn => {
  const { openContext, ref, isContextOpen, closeContext } = useContextMenu()
  // without it every menu would show its power features as locked
  const powerpack = useContext(PowerpackContext)
  const { powerLicense, setPowerpackDialog } = powerConfig ?? powerpack ?? {}

  const getModel = useCallback(
    (menuList: MaybeItem[], ref: RefObject<{ hide: () => void }>): ContextMenuItemType[] => {
      // a divider is the context menu's own line, not an item
      return tidyMenuSections(menuList).map((item) =>
        isMenuDivider(item)
          ? { separator: true }
          : {
              template: (
                <ContextMenuItem
                  key={item.label}
                  contextMenuRef={ref}
                  {...item}
                  powerLicense={powerLicense}
                  onPowerClick={setPowerpackDialog}
                />
              ),
              items: item.items?.length
                ? addTemplateToItems(item.items, ref, { powerLicense, setPowerpackDialog })
                : undefined,
              submenu: item.submenu,
            },
      )
    },
    [powerLicense, setPowerpackDialog],
  )

  const model = useMemo(() => getModel(menuList, ref), [menuList, ref, getModel])

  const handleOpen = (e: MouseEvent, newItems?: MaybeItem[]): void => {
    if (!e || !ref.current) return console.error('No ref or event passed to openContext')

    let newModel
    if (newItems) {
      newModel = getModel(newItems, ref)
    }

    e.preventDefault()
    openContext(e, newModel || model)
  }

  return [handleOpen, closeContext, isContextOpen, ref]
}

export default useCreateContextMenu
