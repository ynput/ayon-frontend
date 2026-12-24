// A pane with one list: a header with search and a filter for the rows, and the list below it
import type { ReactNode } from 'react'
import { Button } from '@ynput/ayon-react-components'
import { TableListHeader, type TableListHeaderItem } from '@shared/components/TableListHeader'
import { EmptyPlaceholder } from '@shared/components/EmptyPlaceholder/EmptyPlaceholder'
import type { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
import { Container } from '@shared/containers/SimpleTable'
import RowsFilter, { type RowsFilterProps } from './RowsFilter'
import { useRowsFilter } from './useRowsFilter'

export interface ListFilterProps {
  filter?: QueryFilter
  // without it the list has no filter: the page can't keep one
  onFilterChange?: (filter: QueryFilter | undefined) => void
}

interface FilterPaneProps
  extends ListFilterProps,
    Omit<RowsFilterProps, 'filter' | 'onChange' | 'rows'> {
  title: string
  // what the list has, in the search and filter labels
  subject: string
  search: string | undefined
  onSearch: (search: string | undefined) => void
  // a pasted list becomes a comma (OR) search
  searchPasteList?: boolean
  // after the search and the filter
  menuItems?: TableListHeaderItem[]
  // every row, also the ones the filter hides: the filter suggests their values
  filterRows: RowsFilterProps['rows']
  // in place of the list while the search and filter hide every row
  noMatches?: string | false
  children: ReactNode
}

const FilterPane = ({
  title,
  subject,
  search,
  onSearch,
  searchPasteList,
  menuItems = [],
  filterRows,
  filter,
  onFilterChange,
  noMatches,
  children,
  ...filterProps
}: FilterPaneProps) => {
  const {
    showFilter,
    hasFilter,
    filterRef,
    onFilterChange: handleFilterChange,
    menuItem,
  } = useRowsFilter({
    id: `${subject.replace(' ', '-')}-filter`,
    label: `Filter ${subject}`,
    filter,
    onChange: (newFilter) => onFilterChange?.(newFilter),
  })

  return (
    <Container>
      <TableListHeader
        title={title}
        searchLabel={`Search ${subject}`}
        search={search}
        onSearch={onSearch}
        searchPasteList={searchPasteList}
        menuItems={[...(onFilterChange ? [{ ...menuItem, isPinned: true }] : []), ...menuItems]}
      />
      {onFilterChange && showFilter && (
        <RowsFilter
          {...filterProps}
          ref={filterRef}
          rows={filterRows}
          filter={filter}
          onChange={handleFilterChange}
        />
      )}
      {noMatches ? (
        <EmptyPlaceholder className="compact" icon="filter_alt_off" message={noMatches}>
          {hasFilter && (
            <Button label="Clear filter" onClick={() => handleFilterChange(undefined)} />
          )}
        </EmptyPlaceholder>
      ) : (
        children
      )}
    </Container>
  )
}

export default FilterPane
