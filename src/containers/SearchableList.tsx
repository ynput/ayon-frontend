// A list with a title, a search and a menu in its header: the lists beside a page's content
// (bundles, access groups, anatomy presets, addons, sites, teams)
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { TableListHeader, type TableListHeaderItem } from '@shared/components/TableListHeader'
import SimpleTable, {
  Container,
  SimpleTableProvider,
  type SimpleTableProps,
  type SimpleTableRow,
} from '@shared/containers/SimpleTable'

// a flat row: its name is its id and it has no data of its own, unless set
export type SearchableListRow = Pick<SimpleTableRow, 'id' | 'label'> & Partial<SimpleTableRow>

interface SearchableListProps
  extends Omit<
    SimpleTableProps,
    'title' | 'data' | 'isLoading' | 'ariaLabel' | 'globalFilter' | 'style' | 'children'
  > {
  // also names the table for screen readers
  title: string
  searchLabel: string
  // the actions in the header
  menuItems?: TableListHeaderItem[]
  rows: SearchableListRow[]
  isLoading?: boolean
  selection: string[]
  onSelectionChange: (ids: string[]) => void
  // in place of the rows (an error)
  placeholder?: ReactNode
  style?: CSSProperties
}

const SearchableList = ({
  title,
  searchLabel,
  menuItems,
  rows,
  isLoading = false,
  selection,
  onSelectionChange,
  placeholder,
  style,
  ...tableProps
}: SearchableListProps) => {
  const [search, setSearch] = useState<string>()

  const data = useMemo(
    () =>
      rows.map(
        (row): SimpleTableRow => ({ name: row.id, subRows: [], data: { id: row.id }, ...row }),
      ),
    [rows],
  )

  return (
    <SimpleTableProvider
      rowSelection={Object.fromEntries(selection.map((id) => [id, true]))}
      onRowSelectionChange={(rows) => onSelectionChange(Object.keys(rows))}
    >
      <Container style={style}>
        <TableListHeader
          title={title}
          menuItems={menuItems}
          searchLabel={searchLabel}
          search={search}
          onSearch={setSearch}
        />
        {placeholder || (
          <SimpleTable
            {...tableProps}
            ariaLabel={title}
            data={data}
            isLoading={isLoading}
            globalFilter={search}
          />
        )}
      </Container>
    </SimpleTableProvider>
  )
}

export default SearchableList
