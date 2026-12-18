import type { MenuItemType } from './Menu'
import { MENU_SECTION_RESULT_CLASS } from './menuSections'

// desc is the direction a field starts in when it is picked
export interface SortMenuOption<T extends string = string> {
  id: T
  label: string
  desc: boolean
}

export interface SortMenuValue<T extends string = string> {
  by: T
  desc: boolean
}

// a group of options in a submenu of its own, like the Add column menu's (e.g. Folder attributes)
export interface SortMenuSection<T extends string = string> {
  id: string
  label: string
  icon?: string
  options: SortMenuOption<T>[]
}

export interface SortMenuMatch<T extends string = string> {
  option: SortMenuOption<T>
  section?: SortMenuSection<T>
}

export interface SortMenuItemArgs<T extends string> {
  options: SortMenuOption<T>[]
  sections?: SortMenuSection<T>[]
  sort: SortMenuValue<T>
  onChange: (sort: SortMenuValue<T>) => void
  id?: string
  label?: string
  icon?: string
  // the search row, and the options matching what is typed in it (none typed: undefined)
  search?: { item: MenuItemType; matches?: SortMenuMatch<T>[] }
}

// like the Columns panel search: every typed word is in "<section> / <label>"
export const matchSortOptions = <T extends string>(
  options: SortMenuOption<T>[],
  sections: SortMenuSection<T>[],
  search: string,
): SortMenuMatch<T>[] | undefined => {
  const terms = search.toLowerCase().split(/\s+/).filter(Boolean)
  if (!terms.length) return undefined
  const all: SortMenuMatch<T>[] = [
    ...options.map((option) => ({ option })),
    ...sections.flatMap((section) => section.options.map((option) => ({ option, section }))),
  ]
  return all.filter(({ option, section }) => {
    const text = [section?.label, option.label].filter(Boolean).join(' / ').toLowerCase()
    return terms.every((term) => text.includes(term))
  })
}

// a "Sort" submenu: the direction first (as in Review's playlist), then the fields, then the
// sections; picking a field selects it in the direction it starts in. While something is typed in
// the search row, it lists the matching fields of every section instead.
export const buildSortMenuItem = <T extends string>({
  options,
  sections = [],
  sort,
  onChange,
  id = 'sort',
  label = 'Sort',
  icon = 'sort',
  search,
}: SortMenuItemArgs<T>): MenuItemType => {
  // a result names its section: attributes can share a name with a field
  const toItem = ({ option, section }: SortMenuMatch<T>, isResult = false): MenuItemType => ({
    id: `${id}-${option.id}`,
    label: isResult && section ? [option.label, section.label] : option.label,
    className: isResult && section ? MENU_SECTION_RESULT_CLASS : undefined,
    onClick: () => onChange({ by: option.id, desc: option.desc }),
    selected: sort.by === option.id,
  })

  if (search?.matches) {
    return {
      id,
      label,
      icon,
      items: [
        search.item,
        ...(search.matches.length
          ? search.matches.map((match) => toItem(match, true))
          : [
              {
                id: `${id}-no-match`,
                label: 'No matching options',
                disabled: true,
                disableClose: true,
              },
            ]),
      ],
    }
  }

  return {
    id,
    label,
    icon,
    items: [
      ...(search ? [search.item] : []),
      {
        id: `${id}-reverse`,
        label: sort.desc ? 'Sort ascending' : 'Sort descending',
        icon: sort.desc ? 'arrow_upward' : 'arrow_downward',
        onClick: () => onChange({ ...sort, desc: !sort.desc }),
      },
      { id: 'divider' },
      ...options.map((option) => toItem({ option })),
      { id: 'divider' },
      ...sections
        .filter((section) => section.options.length)
        .map((section) => ({
          id: `${id}-${section.id}`,
          label: section.label,
          icon: section.icon,
          highlighted: section.options.some((option) => option.id === sort.by),
          items: section.options.map((option) => toItem({ option, section })),
        })),
    ],
  }
}
