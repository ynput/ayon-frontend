import { useMemo, useRef, useState } from 'react'
import { useMenuContext } from '@shared/context'
import { MenuSearch } from './MenuSearch'
import { buildSortMenuItem, matchSortOptions } from './sortMenuItem'
import type { SortMenuItemArgs, SortMenuOption } from './sortMenuItem'

/**
 * A "Sort" submenu (buildSortMenuItem) that can be searched when it has sections: the search row
 * comes first, Enter picks the first match and closes the menu.
 */
export const useSortMenuItem = <T extends string>(args: Omit<SortMenuItemArgs<T>, 'search'>) => {
  const { options, sections = [], onChange, id = 'sort' } = args
  const { setMenuOpen } = useMenuContext()
  const [search, setSearch] = useState('')
  const matches = matchSortOptions(options, sections, search)

  // refs: an open submenu can keep an older search row, whose handlers must still be current
  const firstMatchRef = useRef<SortMenuOption<T>>()
  firstMatchRef.current = matches?.[0]?.option
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const setMenuOpenRef = useRef(setMenuOpen)
  setMenuOpenRef.current = setMenuOpen

  const searchItem = useMemo(
    () => ({
      id: `${id}-search`,
      node: (
        <MenuSearch
          key={`${id}-search`}
          onChange={setSearch}
          onSubmit={() => {
            const option = firstMatchRef.current
            if (!option) return
            onChangeRef.current({ by: option.id, desc: option.desc })
            setMenuOpenRef.current(false)
          }}
        />
      ),
    }),
    [id],
  )

  const isSearchable = sections.some((section) => section.options.length)
  return buildSortMenuItem({
    ...args,
    search: isSearchable ? { item: searchItem, matches } : undefined,
  })
}
