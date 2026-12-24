// A pane with one list (the tasks, the workfiles): a header with search and a filter for the rows,
// like the slicer's, and the list below it.
import { useContext, useMemo, type ReactNode } from 'react'
import { Button } from '@ynput/ayon-react-components'
import { TableListHeader } from '@shared/components/TableListHeader'
import { EmptyPlaceholder } from '@shared/components/EmptyPlaceholder/EmptyPlaceholder'
import type { FilterFieldType } from '@shared/components/SearchFilter/useBuildFilterOptions'
import { RowsFilter, useRowsFilter } from '@shared/containers/RowsFilter'
import type { FilterableRow } from '@shared/containers/RowsFilter/RowsFilter'
import { ProjectDataContext } from '@shared/containers/ProjectTreeTable/context/project-data'
import type { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
import { Container } from '@shared/containers/SimpleTable'
import { useGlobalContext } from '@shared/context'

export interface ListFilterProps {
  filter?: QueryFilter
  // without it the list has no filter: the page can't keep one
  onFilterChange?: (filter: QueryFilter | undefined) => void
}

interface ListPaneProps extends ListFilterProps {
  title: string
  // what the list has, in the search and filter labels
  subject: string
  projectName: string | null
  search: string | undefined
  onSearch: (search: string | undefined) => void
  scope: 'task' | 'workfile'
  filterTypes: FilterFieldType[]
  // every row, also the ones the filter hides: the filter suggests their values
  filterRows: FilterableRow[]
  // the filter hides every row
  noMatches: boolean
  children: ReactNode
}

const ListPane = ({
  title,
  subject,
  projectName,
  search,
  onSearch,
  scope,
  filterTypes,
  filterRows,
  filter,
  onFilterChange,
  noMatches,
  children,
}: ListPaneProps) => {
  const {
    showFilter,
    filterRef,
    onFilterChange: handleFilterChange,
    menuItem,
  } = useRowsFilter({
    id: `${scope}-filter`,
    label: `Filter ${subject}`,
    filter,
    onChange: (newFilter) => onFilterChange?.(newFilter),
  })

  // the attributes the user can read
  const { attributes: globalAttributes } = useGlobalContext()
  const attributes = useContext(ProjectDataContext)?.attribFields ?? globalAttributes
  const scopeAttributes = useMemo(
    () => attributes.filter((attribute) => attribute.scope?.includes(scope)),
    [attributes, scope],
  )

  return (
    <Container>
      <TableListHeader
        title={title}
        searchLabel={`Search ${subject}`}
        search={search}
        onSearch={onSearch}
        searchPasteList
        menuItems={onFilterChange ? [{ ...menuItem, isPinned: true }] : []}
      />
      {onFilterChange && showFilter && (
        <RowsFilter
          ref={filterRef}
          projectName={projectName ?? ''}
          scope={scope}
          filterTypes={filterTypes}
          rows={filterRows}
          attributes={scopeAttributes}
          filter={filter}
          onChange={handleFilterChange}
        />
      )}
      {noMatches ? (
        <EmptyPlaceholder
          className="compact"
          icon="filter_alt_off"
          message={`No ${subject} match the filter`}
        >
          <Button label="Clear filter" onClick={() => handleFilterChange(undefined)} />
        </EmptyPlaceholder>
      ) : (
        children
      )}
    </Container>
  )
}

export default ListPane
