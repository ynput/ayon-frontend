import { useRef, useState } from 'react'
import type { SearchFilterRef } from '@ynput/ayon-react-components'
import type { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
import type { TableListHeaderItem } from '@shared/components/TableListHeader'
import { hasFolderFilter } from '@shared/containers/Slicer/util/hierarchyFilter'

interface UseRowsFilterProps {
  id: string
  label: string
  filter: QueryFilter | undefined
  onChange: (filter: QueryFilter | undefined) => void
}

// The filter bar of a panel's rows and its item in the panel's menu: the bar shows while a filter
// is set, or after picking the item
export const useRowsFilter = ({ id, label, filter, onChange }: UseRowsFilterProps) => {
  const [isOpen, setIsOpen] = useState(false)
  const filterRef = useRef<SearchFilterRef>(null)
  const hasFilter = hasFolderFilter(filter)
  const showFilter = isOpen || hasFilter

  const onFilterChange = (newFilter: QueryFilter | undefined) => {
    onChange(newFilter)
    if (!newFilter) setIsOpen(false)
  }

  const menuItem: TableListHeaderItem = {
    id,
    label,
    icon: 'filter_alt',
    // while it filters, it is a highlighted header button
    isPinned: hasFilter,
    active: showFilter,
    buttonProps: { tooltip: label },
    onClick: () => {
      if (showFilter && !hasFilter) return setIsOpen(false)
      setIsOpen(true)
      // the bar may only mount now
      setTimeout(() => filterRef.current?.open())
    },
  }

  return { showFilter, hasFilter, filterRef, onFilterChange, menuItem }
}
