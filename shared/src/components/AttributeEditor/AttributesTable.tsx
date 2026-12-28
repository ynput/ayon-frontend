import { useMemo, useState } from 'react'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import styled from 'styled-components'
import { Icon } from '@ynput/ayon-react-components'
import { DRAG_HANDLE_COLUMN_ID } from '@shared/containers/ProjectTreeTable/constants'
import { ListTableRowDragHandle, RecordsTable } from '@shared/containers/ListTable'
import type { ContextMenuItemType } from '@shared/containers/ContextMenu/useCreateContextMenu'
import { formatDateTime } from '@shared/util/formatDate'
import { BooleanValue } from '../DoneCheckbox'
import { getUiTypeIcon, getUiTypeLabel } from './attributeTypeMap'
import type { AttributeForm } from './AttributeEditorForm'

/** the columns every attribute table can show, read from the definition */
export type AttributesTableColumn =
  | 'title'
  | 'name'
  | 'type'
  | 'scope'
  | 'origin'
  | 'example'
  | 'description'
  | 'inherit'

export const DEFAULT_ATTRIBUTES_TABLE_COLUMNS: AttributesTableColumn[] = ['title', 'type', 'scope']

export interface AttributesTableProps<T> {
  /** the rows, in the order they are stored */
  data: T[]
  /** how a row reads as an attribute definition; the built-in columns and the row id come from it */
  getAttribute: (row: T) => AttributeForm
  /** the built-in columns, in order */
  columns?: AttributesTableColumn[]
  /** the app's own columns, after the built-in ones */
  extraColumns?: ColumnDef<T, any>[]
  /** names of the selected attributes */
  selection?: string[]
  onSelectionChange?: (names: string[]) => void
  multiSelection?: boolean
  /** shows a drag handle on each row (hidden while the table is sorted by a column) */
  onReorder?: (name: string, targetName: string) => void
  /** right click: the menu for these attributes (the selection, or the clicked row outside it) */
  getContextMenu?: (names: string[]) => ContextMenuItemType[] | undefined
  isLoading?: boolean
  emptyMessage?: string
  hasNextPage?: boolean
  isFetchingNextPage?: boolean
  fetchNextPage?: () => void
  getIsRowInactive?: (row: T) => boolean
  /** marks a row with unsaved changes, for pages that save with a button */
  getIsRowChanged?: (row: T) => boolean
  /** local storage key for the column widths */
  sizingKey?: string
  ariaLabel?: string
}

const Text = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const SecondaryText = styled(Text)`
  color: var(--md-sys-color-on-surface-variant);
`

const TypeIcon = styled(Icon)`
  color: var(--md-sys-color-on-surface-variant);
`

const textCell = (secondary?: boolean) =>
  function TextCell({ getValue }: { getValue: () => unknown }) {
    const value = String(getValue() ?? '')
    const Cell = secondary ? SecondaryText : Text
    return <Cell title={value}>{value}</Cell>
  }

const builtInColumn = <T,>(
  id: AttributesTableColumn,
  get: (row: T) => AttributeForm,
): ColumnDef<T, any> => {
  switch (id) {
    case 'title':
      return {
        id,
        header: 'Title',
        size: 200,
        accessorFn: (row) => get(row).data.title || get(row).name,
        // the name is in the tooltip, titles can be the same
        cell: ({ row, getValue }) => {
          const title = getValue()
          const { name } = get(row.original)
          return <Text title={title === name ? title : `${title} (${name})`}>{title}</Text>
        },
      }
    case 'name':
      return {
        id,
        header: 'Name',
        size: 180,
        accessorFn: (row) => get(row).name,
        cell: textCell(true),
      }
    case 'type':
      return {
        id,
        header: 'Type',
        size: 150,
        accessorFn: (row) => {
          const { type, enum: values, enumResolver } = get(row).data
          return getUiTypeLabel(type, values, enumResolver)
        },
        cell: ({ row, getValue }) => {
          const { type, enum: values, enumResolver } = get(row.original).data
          return (
            <>
              <TypeIcon icon={getUiTypeIcon(type, values, enumResolver)} />
              <SecondaryText title={getValue()}>{getValue()}</SecondaryText>
            </>
          )
        },
      }
    case 'scope':
      return {
        id,
        header: 'Scopes',
        size: 280,
        accessorFn: (row) => (get(row).scope ?? []).join(', '),
        cell: textCell(true),
      }
    case 'origin':
      return {
        id,
        header: 'Origin',
        size: 90,
        accessorFn: (row) => (get(row).builtin ? 'Built-in' : 'Custom'),
        cell: textCell(true),
      }
    case 'example':
      return {
        id,
        header: 'Example',
        size: 160,
        accessorFn: (row) => {
          const { type, example } = get(row).data
          if (type === 'datetime') return formatDateTime(example) || example || ''
          return example ?? ''
        },
        cell: textCell(true),
      }
    case 'description':
      return {
        id,
        header: 'Description',
        size: 240,
        meta: { listTableGrow: true },
        accessorFn: (row) => get(row).data.description ?? '',
        cell: textCell(true),
      }
    case 'inherit':
      return {
        id,
        header: 'Inherit',
        size: 90,
        accessorFn: (row) => !!get(row).data.inherit,
        cell: ({ getValue }) => <BooleanValue value={!!getValue()} />,
      }
  }
}

/** The table of attribute definitions in core settings and in addons (Planner, Time Tracker).
 * Read only: rows are edited in the attribute editor next to it. It is a RecordsTable, like the
 * other tables of records in AYON. */
export const AttributesTable = <T,>({
  data,
  getAttribute,
  columns = DEFAULT_ATTRIBUTES_TABLE_COLUMNS,
  extraColumns,
  selection = [],
  onSelectionChange,
  multiSelection = false,
  onReorder,
  getContextMenu,
  isLoading,
  emptyMessage = 'No attributes found.',
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  getIsRowInactive,
  getIsRowChanged,
  sizingKey = 'attributes-table-column-sizing',
  ariaLabel = 'Attributes',
}: AttributesTableProps<T>) => {
  const [sorting, setSorting] = useState<SortingState>([])
  // rows move only in stored order: sorted by a column, a drop has no place to land
  const canReorder = !!onReorder && !sorting.length && !isLoading && data.length > 1

  const tableColumns = useMemo(
    () => [
      // stays while there is nothing to drag, so the columns don't move when the table is sorted
      ...(onReorder
        ? [
            {
              id: DRAG_HANDLE_COLUMN_ID,
              header: '',
              size: 36,
              enableResizing: false,
              enableSorting: false,
              cell: () => (canReorder ? <ListTableRowDragHandle /> : null),
            } satisfies ColumnDef<T, any>,
          ]
        : []),
      ...columns.map((id) => builtInColumn<T>(id, getAttribute)),
      ...(extraColumns ?? []).map((column) => ({
        ...column,
        id: column.id ?? String((column as { accessorKey?: unknown }).accessorKey),
      })),
    ],
    [!onReorder, canReorder, columns, extraColumns, getAttribute],
  )

  const handleReorder = (from: number, to: number) => {
    const name = data[from] && getAttribute(data[from]).name
    const target = data[to] && getAttribute(data[to]).name
    if (name && target && name !== target) onReorder?.(name, target)
  }

  return (
    <RecordsTable<T>
      ariaLabel={ariaLabel}
      data={data}
      columns={tableColumns}
      getRowId={(row) => getAttribute(row).name}
      stateKey={sizingKey}
      enableSorting
      // not remembered: rows can't be dragged while the table is sorted
      sorting={sorting}
      onSortingChange={setSorting}
      isLoading={isLoading && !data.length}
      emptyMessage={emptyMessage}
      selectedRows={selection}
      onSelectedRowsChange={onSelectionChange}
      multiSelection={multiSelection}
      toggleOnClick
      selectOnContextMenu={false}
      onReorderRows={canReorder ? handleReorder : undefined}
      rowContextMenuBuilders={
        getContextMenu && [
          // outside the selection the menu is for the clicked row alone, the selection stays
          (_e, { selectedRows }) => getContextMenu(selectedRows),
        ]
      }
      getIsRowInactive={getIsRowInactive}
      getRowClassName={(row) => (getIsRowChanged?.(row) ? 'changed' : undefined)}
      hasNextPage={hasNextPage}
      isFetchingNextPage={isFetchingNextPage}
      fetchNextPage={fetchNextPage}
      scrollToSelection
    />
  )
}
