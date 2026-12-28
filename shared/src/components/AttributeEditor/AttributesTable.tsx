import { useCallback, useMemo, useState } from 'react'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import styled from 'styled-components'
import { DRAG_HANDLE_COLUMN_ID } from '@shared/containers/ProjectTreeTable/constants'
import {
  ListTable,
  ListTableRowDragHandle,
  type ListTableRowContextMenuBuilder,
} from '@shared/containers/ListTable'
import type { ContextMenuItemType } from '@shared/containers/ContextMenu/useCreateContextMenu'
import { useLocalStorage } from '@shared/hooks/useLocalStorage'
import { formatDateTime } from '@shared/util/formatDate'
import { BooleanValue } from '../DoneCheckbox'
import { getUiTypeLabel } from './attributeTypeMap'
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

export const DEFAULT_ATTRIBUTES_TABLE_COLUMNS: AttributesTableColumn[] = [
  'title',
  'name',
  'type',
  'scope',
]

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

const PLACEHOLDER_ID = '__attributes_table_placeholder__'
type Placeholder = { __listTablePlaceholder: true; label: string }
const isPlaceholder = (row: unknown): row is Placeholder =>
  !!row && typeof row === 'object' && '__listTablePlaceholder' in row

const EMPTY_ATTRIBUTE: AttributeForm = { name: '', builtin: false, data: { type: 'string' } }
const noUpdate = () => {}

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
        cell: textCell(),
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
        size: 130,
        accessorFn: (row) => {
          const { type, enum: values, enumResolver } = get(row).data
          return getUiTypeLabel(type, values, enumResolver)
        },
        cell: textCell(true),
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

const dragColumn = <T,>(): ColumnDef<T, any> => ({
  id: DRAG_HANDLE_COLUMN_ID,
  header: '',
  size: 36,
  enableResizing: false,
  enableSorting: false,
  cell: () => <ListTableRowDragHandle />,
})

/** The table of attribute definitions in core settings and in addons (Planner, Time Tracker).
 * Read only: rows are edited in the attribute editor next to it. */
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
  const [columnSizing, setColumnSizing] = useLocalStorage(sizingKey, {})

  // the placeholder row (loading, empty) has no definition behind it
  const get = useCallback(
    (row: T) => (isPlaceholder(row) ? EMPTY_ATTRIBUTE : getAttribute(row)),
    [getAttribute],
  )
  const getRowId = useCallback(
    (row: T) => (isPlaceholder(row) ? PLACEHOLDER_ID : get(row).name),
    [get],
  )

  // rows move only in stored order: sorted by a column, a drop has no place to land
  const canReorder = !!onReorder && !sorting.length && !isLoading && data.length > 1

  const tableColumns = useMemo(
    () => [
      ...(canReorder ? [dragColumn<T>()] : []),
      ...columns.map((id) => builtInColumn<T>(id, get)),
      ...(extraColumns ?? []),
    ],
    [canReorder, columns, extraColumns, get],
  )

  // ListTable shows only the columns it is told to, in the order it was first given: a column
  // added later (the drag handle once the rows load) would go last
  const columnIds = useMemo(
    () => tableColumns.map((c) => (c.id ?? (c as { accessorKey?: string }).accessorKey) as string),
    [tableColumns],
  )
  const columnVisibility = useMemo(
    () => Object.fromEntries(columnIds.map((id) => [id, true])),
    [columnIds],
  )

  const rows = useMemo(() => {
    if (isLoading && !data.length) {
      return [{ __listTablePlaceholder: true, label: 'Loading attributes...' } as unknown as T]
    }
    if (!data.length) return [{ __listTablePlaceholder: true, label: emptyMessage } as unknown as T]
    return data
  }, [data, isLoading, emptyMessage])

  const handleReorder = useCallback(
    (from: number, to: number) => {
      const name = data[from] && getRowId(data[from])
      const target = data[to] && getRowId(data[to])
      if (name && target && name !== target) onReorder?.(name, target)
    },
    [data, getRowId, onReorder],
  )

  const contextMenuBuilders = useMemo<ListTableRowContextMenuBuilder<T>[]>(() => {
    if (!getContextMenu) return []
    return [
      (_e, { row, rowId, isSelected, selectedRows }) => {
        if (isPlaceholder(row.original)) return undefined
        // outside the selection the menu is for the clicked row alone, the selection stays
        return getContextMenu(isSelected ? selectedRows : [rowId])
      },
    ]
  }, [getContextMenu])

  const handleSelectedRowsChange = useCallback(
    (ids: string[]) => onSelectionChange?.(ids.filter((id) => id !== PLACEHOLDER_ID)),
    [onSelectionChange],
  )

  return (
    <ListTable<T>
      variant="grid"
      ariaLabel={ariaLabel}
      data={rows}
      columns={tableColumns}
      getRowId={getRowId}
      defaultColumnVisibility={columnVisibility}
      columnOrder={columnIds}
      editable={false}
      onUpdateRow={noUpdate}
      cellWrapper={null}
      enableExpanding={false}
      enableSorting
      sorting={sorting}
      onSortingChange={setSorting}
      enableColumnResizing
      columnSizing={columnSizing}
      onColumnSizingChange={setColumnSizing}
      selectedRows={selection}
      onSelectedRowsChange={handleSelectedRowsChange}
      multiSelection={multiSelection}
      onReorderRows={canReorder ? handleReorder : undefined}
      rowContextMenuBuilders={contextMenuBuilders}
      getIsRowInactive={getIsRowInactive}
      getRowClassName={(row) =>
        !isPlaceholder(row) && getIsRowChanged?.(row) ? 'changed' : undefined
      }
      hasNextPage={hasNextPage}
      isFetchingNextPage={isFetchingNextPage}
      fetchNextPage={fetchNextPage}
      scrollToSelection
    />
  )
}
