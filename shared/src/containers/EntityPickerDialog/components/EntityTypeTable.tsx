// Show's all data for a specific entity type with parent ids and optional search
// When entity type is folder, the data defaults to a tree table when not searching and a flat table when searching

import { FC } from 'react'
import { createPortal } from 'react-dom'
import { PickerEntityType } from '../EntityPickerDialog'
import SimpleTable from '@shared/containers/SimpleTable/SimpleTable'
import { Container } from '@shared/containers/SimpleTable/SimpleTable.styled'
import type { SimpleTableRow } from '@shared/containers/SimpleTable/SimpleTable.types'
import { TableListHeader } from '@shared/components/TableListHeader'
import { upperFirst } from 'lodash'
import { EmptyPlaceholder } from '@shared/components/EmptyPlaceholder/EmptyPlaceholder'
import { EntityTooltip } from '@shared/components/EntityTooltip'
import { useRowTooltip } from '../hooks/useRowTooltip'

interface EntityTypeTableProps {
  entityType: PickerEntityType
  projectName: string
  tableData: SimpleTableRow[] // Folder data if this is a folder table
  isLoading?: boolean // Whether folders are loading
  error?: string // Error message if any
  search?: string // The search term to filter the entities
  onSearch?: (search: string | undefined) => void // Callback to handle search changes
  isFolderHierarchy?: boolean // Whether this is a folder hierarchy table
  isMultiSelect?: boolean // Whether to allow multiple selection
  onRowSubmit?: (id: string) => void // Callback when a row is submitted (e.g., double-clicked)
  onScrollBottom?: () => void // Callback when scrolled to the bottom of the table
  scrollToRowId?: string // Row scrolled into view once, when it first shows
  focusScrolledRow?: boolean // false keeps the focus in the search bar
}

const findRow = (rows: SimpleTableRow[], id: string): SimpleTableRow | undefined => {
  for (const row of rows) {
    if (row.id === id) return row
    const found = row.subRows?.length ? findRow(row.subRows, id) : undefined
    if (found) return found
  }
}

const EntityTypeTable: FC<EntityTypeTableProps> = ({
  entityType,
  projectName,
  tableData,
  isLoading = false,
  error,
  search,
  onSearch,
  isFolderHierarchy,
  isMultiSelect,
  onRowSubmit,
  onScrollBottom,
  scrollToRowId,
  focusScrolledRow,
}) => {
  const tooltip = useRowTooltip(entityType, tableData)
  const isSearching = typeof search === 'string'

  const handleDoubleClick = (e: React.MouseEvent<HTMLTableRowElement>) => {
    e.preventDefault()
    const id = e.currentTarget.id
    const row = findRow(tableData, id)
    // loading rows are placeholders, not entities
    if (row && !row.isDisabled) {
      onRowSubmit?.(id)
    }
  }

  return (
    <Container>
      {onSearch && (
        <TableListHeader
          title={upperFirst(entityType) + 's'}
          menuItems={[
            {
              id: 'search',
              label: `Search ${entityType}s`,
              icon: 'search',
              isPinned: true,
              active: isSearching,
              buttonProps: { tooltip: isSearching ? 'Close search' : `Search ${entityType}s` },
              onClick: () => onSearch(isSearching ? undefined : ''),
            },
          ]}
          search={search}
          onSearch={onSearch}
          // only the folder search runs here and reads commas as OR; the others search on the server
          searchPasteList={entityType === 'folder'}
        />
      )}
      {!isLoading && !tableData?.length && (
        <EmptyPlaceholder message={`No ${entityType}s found`} error={error} />
      )}
      <SimpleTable
        data={tableData}
        isLoading={isLoading}
        isExpandable={isFolderHierarchy}
        rowHeight={34}
        imgRatio={16 / 9}
        imgPosition="end"
        isMultiSelect={isMultiSelect}
        onScrollBottom={onScrollBottom}
        scrollToRowId={scrollToRowId}
        focusScrolledRow={focusScrolledRow}
        pt={{
          row: {
            onDoubleClick: handleDoubleClick,
            onMouseOver: tooltip.onMouseOver,
            onMouseLeave: tooltip.onMouseLeave,
          },
        }}
      />
      {tooltip.hovered &&
        createPortal(
          <EntityTooltip
            entityType={tooltip.hovered.entityType}
            entityId={tooltip.hovered.entityId}
            projectName={projectName}
            pos={tooltip.hovered.pos}
            {...tooltip.tooltipProps}
          />,
          document.body,
        )}
    </Container>
  )
}

export default EntityTypeTable
