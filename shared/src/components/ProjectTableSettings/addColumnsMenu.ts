import type React from 'react'
import { upperFirst } from 'lodash'
import type { MenuItemType } from '../Menu'
import type { SettingsPanelItem } from '../SettingsPanel/SettingsPanelItemTemplate'
import type { EntityType } from '@shared/containers'
import { getColumnIcon } from '@shared/containers/ProjectTreeTable'
import { getEntityTypeIcon } from '@shared/util'

export const DEFAULT_COLUMN_ICON = 'text_fields'

export const getDefaultColumnIcon = ({
  field,
  parentScope,
}: Pick<AddColumnItem, 'field' | 'parentScope'>) =>
  field ? getColumnIcon(field) : parentScope ? getEntityTypeIcon(parentScope) : DEFAULT_COLUMN_ICON

export type AddColumnItem = SettingsPanelItem & {
  attrib?: { builtin?: boolean; scope?: string[] }
  field?: string
  isLink?: boolean
  parentScope?: EntityType
  // the submenu an addon column sits in (tableColumn slot's `menu`), shared by name
  menu?: string
}

export type AddColumnSection = {
  id: string
  label: string
  icon: string
  match: (item: AddColumnItem) => boolean
}

// tables showing a single entity name their attributes after it, mixed tables stay generic
const getAttributesLabel = (scopes: string[]) =>
  scopes.length === 1
    ? `${scopes[0].charAt(0).toUpperCase() + scopes[0].slice(1)} attributes`
    : 'Attributes'

const getActiveAddColumnSections = (
  scopes: string[] = [],
  columns: AddColumnItem[] = [],
): AddColumnSection[] => [
  {
    id: 'attributes',
    label: getAttributesLabel(scopes),
    icon: 'text_fields',
    match: (item) => !!item.attrib && !item.parentScope,
  },
  {
    id: 'links',
    label: 'Links',
    icon: 'link',
    match: (item) => !!item.isLink && !item.parentScope,
  },
  ...Array.from(new Set(columns.map((column) => column.parentScope).filter(Boolean))).map(
    (parentScope) => ({
      id: `parent-${parentScope}`,
      label: `${(parentScope as string).charAt(0).toUpperCase()}${(parentScope as string).slice(
        1,
      )} fields`,
      icon: getEntityTypeIcon(parentScope as string),
      match: (item: AddColumnItem) => item.parentScope === parentScope,
    }),
  ),
]

export const getAddColumnSection = (
  item: AddColumnItem,
  scopes: string[] = [],
): AddColumnSection | undefined =>
  getActiveAddColumnSections(scopes, [item]).find((section) => section.match(item))

export const buildAddColumnsMenu = ({
  columns,
  onToggle,
  isColumnVisible,
  onPaintStart,
  onPaintEnter,
  onDragStart,
  scopes = [],
  extraItems = [],
  flatAttributes = false,
}: {
  columns: AddColumnItem[]
  onToggle: (columnId: string) => void
  isColumnVisible: (columnId: string) => boolean
  // pressing an item and dragging over others applies the same show/hide to all of them
  onPaintStart?: (columnId: string) => void
  onPaintEnter?: (columnId: string, pressed: boolean) => void
  // pressing an item and dragging out of the menu drops the column into the table header
  onDragStart?: (column: AddColumnItem, event: React.PointerEvent) => void
  scopes?: string[]
  // page actions appended at the end, e.g. Lists' "List attributes"
  extraItems?: MenuItemType[]
  // attributes in the menu itself, the custom ones after a divider, instead of in a submenu
  flatAttributes?: boolean
}): MenuItemType[] => {
  const toMenuItem = (column: AddColumnItem): MenuItemType => {
    const visible = isColumnVisible(column.value)
    return {
      id: column.value,
      label: column.label,
      icon: column.icon ?? getDefaultColumnIcon(column),
      hoverIcon: onDragStart ? 'drag_indicator' : undefined,
      disableClose: true,
      active: visible,
      reserveActiveSlot: true,
      onClick: () => onToggle(column.value),
      onPointerDown: (event: React.PointerEvent) => {
        onPaintStart?.(column.value)
        onDragStart?.(column, event)
      },
      onPointerEnter: (event: React.PointerEvent) =>
        onPaintEnter?.(column.value, event.buttons > 0),
    }
  }

  const activeSections = getActiveAddColumnSections(scopes, columns)

  const sectioned = new Map(activeSections.map((section) => [section.id, [] as AddColumnItem[]]))
  const topLevel: AddColumnItem[] = []
  const customAttributes: AddColumnItem[] = []

  const submenus = new Map<string, AddColumnItem[]>()

  columns.forEach((column) => {
    const section = activeSections.find((s) => s.match(column))
    if (flatAttributes && section?.id === 'attributes') {
      if (column.attrib?.builtin) topLevel.push(column)
      else customAttributes.push(column)
    } else if (section) sectioned.get(section.id)?.push(column)
    else if (column.menu) {
      submenus.set(column.menu, [...(submenus.get(column.menu) || []), column])
    } else topLevel.push(column)
  })

  const sectionItems: MenuItemType[] = activeSections
    .filter((section) => sectioned.get(section.id)?.length)
    .map((section) => {
      const sectionColumns = sectioned.get(section.id) as AddColumnItem[]
      const attributeColumns = sectionColumns.filter((column) => !!column.attrib)
      const linkColumns = sectionColumns.filter((column) => !!column.isLink)
      const fieldItems = sectionColumns
        .filter((column) => !column.attrib && !column.isLink)
        .toSorted((a, b) => a.label.localeCompare(b.label))
        .map(toMenuItem)

      if (!section.id.startsWith('parent-')) {
        return {
          id: section.id,
          label: section.label,
          icon: section.icon,
          items: (section.id === 'attributes'
            ? sectionColumns
            : sectionColumns.toSorted((a, b) => a.label.localeCompare(b.label))
          ).map(toMenuItem),
        }
      }

      const parentScope = section.id.replace('parent-', '')
      const scopeLabel = upperFirst(parentScope)
      return {
        id: section.id,
        label: section.label,
        icon: section.icon,
        items: [
          ...fieldItems,
          ...(attributeColumns.length
            ? [
                {
                  id: `${section.id}-attributes`,
                  label: `${scopeLabel} attributes`,
                  icon: 'text_fields',
                  items: attributeColumns.map(toMenuItem),
                },
              ]
            : []),
          ...(linkColumns.length
            ? [
                {
                  id: `${section.id}-links`,
                  label: `${scopeLabel} links`,
                  icon: 'link',
                  items: linkColumns
                    .toSorted((a, b) => a.label.localeCompare(b.label))
                    .map(toMenuItem),
                },
              ]
            : []),
        ],
      }
    })

  const submenuItems: MenuItemType[] = Array.from(submenus)
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([label, submenuColumns]) => ({
      id: `menu-${label}`,
      label,
      icon: 'extension',
      items: submenuColumns.toSorted((a, b) => a.label.localeCompare(b.label)).map(toMenuItem),
    }))

  const groups = [
    topLevel.map(toMenuItem),
    customAttributes.map(toMenuItem),
    [...sectionItems, ...submenuItems],
    extraItems,
  ].filter((group) => group.length)

  return groups.flatMap((group, i) => (i ? [{ id: 'divider' }, ...group] : group))
}
