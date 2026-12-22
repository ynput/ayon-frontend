import { useMemo, useRef, useState } from 'react'
import {
  CellContext,
  ColumnDef,
  ColumnDefTemplate,
  ExpandedState,
  RowData,
  SortingState,
} from '@tanstack/react-table'
import clsx from 'clsx'
import { ListTable } from './ListTable'
import type { ListTableProps, ListTableRowContextMenuBuilder } from './ListTable.types'
import * as Styled from './RecordsTable.styled'
import { RowDragHandle } from './RowDragHandle'
import { useRecordsTableState } from './hooks/useRecordsTableState'
import { buildGroupedData, isListTableGroupRow } from './utils/buildGroupedData'

type PassedProps<TData> = Pick<
  ListTableProps<TData>,
  | 'fetchNextPage'
  | 'hasNextPage'
  | 'isFetchingNextPage'
  | 'rowContextMenuBuilders'
  | 'onRowDoubleClick'
  | 'selectedRows'
  | 'onSelectedRowsChange'
  | 'multiSelection'
  | 'enableColumnReordering'
  | 'enableSorting'
  | 'getIsRowInactive'
  | 'getRowClassName'
  | 'scrollToSelection'
  | 'toggleOnClick'
  | 'hideHeader'
  | 'rowHeight'
  | 'sorting'
  | 'onSortingChange'
  | 'onReorderRows'
>

export interface RecordsTableProps<TData extends RowData> extends PassedProps<TData> {
  /** Name of the table for screen readers */
  ariaLabel: string
  data: TData[]
  /**
   * Every column needs an id; it is part of css variables, so letters, digits, - and _ only.
   * `cell` is called as a function: render a component from it to use hooks. Without one the value
   * is shown as text, as is a string that it returns.
   */
  columns: ColumnDef<TData, any>[]
  getRowId: (row: TData) => string
  /** localStorage key that keeps the user's column widths, order and sort */
  stateKey?: string
  defaultSorting?: SortingState
  /**
   * Puts the rows under a header for each group, in the order the groups first appear in the data.
   * Rows without a group come last. Not for sortable tables: groups have no values to sort by.
   */
  getGroup?: (row: TData) => string | undefined
  /** Right-clicking a row outside the selection selects it. The menu gets the row either way. */
  selectOnContextMenu?: boolean
  isLoading?: boolean
  /** How many rows shimmer while loading */
  loadingRows?: number
  /** Shown under the header when there are no rows */
  emptyMessage?: string
  className?: string
  style?: React.CSSProperties
}

type LoadingRow = { __recordsTableLoading: string }

const isLoadingRow = (row: unknown): row is LoadingRow =>
  !!row && typeof row === 'object' && '__recordsTableLoading' in row

// text cells end with an ellipsis when the column is too narrow
const TextCell = ({ value }: { value: unknown }) => {
  if (value === null || value === undefined || value === '') return null
  const text = Array.isArray(value) ? value.join(', ') : String(value)
  return (
    <span className="ellipsis" title={text}>
      {text}
    </span>
  )
}

const noUpdate = () => {}

// a sorted table shows another order than the one that dragging changes
const getDragColumn = <TData extends RowData>(isSorted: boolean): ColumnDef<TData, any> => ({
  id: 'drag',
  header: '',
  size: 32,
  enableSorting: false,
  enableResizing: false,
  cell: () => (
    <RowDragHandle
      disabled={isSorted}
      tooltip={isSorted ? 'Clear the sort to reorder' : 'Drag to reorder'}
    />
  ),
})

// The table mounts a column's `cell` as a component. A new function per render would mount every
// cell again (closing an open dropdown), so each column keeps one that calls the latest.
const useStableCells = <TData extends RowData>(columns: ColumnDef<TData, any>[]) => {
  const columnsRef = useRef(columns)
  columnsRef.current = columns
  const cellsRef = useRef(new Map<string, ColumnDefTemplate<CellContext<TData, any>>>())

  return useMemo(
    () =>
      columns.map((column): ColumnDef<TData, any> => {
        const id = column.id as string
        if (!cellsRef.current.has(id)) {
          cellsRef.current.set(id, (context: CellContext<TData, any>) => {
            if (isLoadingRow(context.row.original)) return null
            const cell = columnsRef.current.find((c) => c.id === id)?.cell
            if (cell === undefined) return <TextCell value={context.getValue()} />
            const content = typeof cell === 'function' ? cell(context) : cell
            return typeof content === 'string' ? <TextCell value={content} /> : content
          })
        }
        // the first click on a sort button sorts up, whatever the values are
        return { sortDescFirst: false, ...column, cell: cellsRef.current.get(id) }
      }),
    [columns],
  )
}

// one level of groups that keep the order of the data
const groupRows = <TData extends RowData>(
  data: TData[],
  getGroup: (row: TData) => string | undefined,
) => {
  const groups = [...new Set(data.map(getGroup))]
  return buildGroupedData<TData>(
    data,
    ['group'],
    false,
    (_columnId, row) => {
      const group = getGroup(row)
      return group ? [{ value: group, label: group, sortIndex: groups.indexOf(group) }] : []
    },
    (columnId, groupKey, groupValue) => ({
      id: groupKey,
      __listTableGroup: true,
      __groupColumnId: columnId,
      __groupKey: groupKey,
      __groupValue: groupValue,
      subRows: [],
    }),
    () => undefined,
  )
}

/**
 * ListTable set up for read-only records: compact rows, text cells, resizable columns that keep
 * their widths, order and sort (stateKey), shimmer rows while loading and a message when empty.
 */
export const RecordsTable = <TData extends RowData>({
  ariaLabel,
  data,
  columns,
  getRowId,
  stateKey,
  defaultSorting = [],
  getGroup,
  selectOnContextMenu = true,
  isLoading = false,
  loadingRows = 10,
  emptyMessage,
  className,
  style,
  selectedRows,
  onSelectedRowsChange,
  rowContextMenuBuilders,
  getRowClassName,
  getIsRowInactive,
  toggleOnClick = false,
  enableSorting = false,
  sorting = [],
  onSortingChange,
  onReorderRows,
  ...props
}: RecordsTableProps<TData>) => {
  const [state, setState] = useRecordsTableState(stateKey)
  const activeSorting = onSortingChange ? sorting : state.sorting ?? defaultSorting

  const canReorderRows = !!onReorderRows
  const isSorted = activeSorting.length > 0
  const allColumns = useMemo(
    () => (canReorderRows ? [getDragColumn<TData>(isSorted), ...columns] : columns),
    [columns, canReorderRows, isSorted],
  )
  const tableColumns = useStableCells(allColumns)

  // ListTable hides columns that have no default
  const columnVisibility = useMemo(
    () => Object.fromEntries(allColumns.map((column) => [column.id as string, true])),
    [allColumns],
  )

  const tableData = useMemo(
    () =>
      isLoading
        ? Array.from(
            { length: loadingRows },
            (_, i) => ({ __recordsTableLoading: `loading-${i}` } as TData),
          )
        : getGroup
        ? (groupRows(data, getGroup) as TData[])
        : data,
    [data, isLoading, loadingRows, getGroup],
  )

  // the closed ones, so a group that appears later is open
  const [closedGroups, setClosedGroups] = useState<string[]>([])
  const groupIds = tableData.flatMap((row) => (isListTableGroupRow(row) ? row.id : []))
  const expanded = Object.fromEntries(groupIds.map((id) => [id, !closedGroups.includes(id)]))
  const handleExpandedChange = (next: ExpandedState) =>
    setClosedGroups(next === true ? [] : groupIds.filter((id) => !next[id]))

  const menuBuilders = useMemo(() => {
    if (!rowContextMenuBuilders?.length || isLoading) return undefined
    if (!selectOnContextMenu) return rowContextMenuBuilders
    const selectRow: ListTableRowContextMenuBuilder<TData> = (
      _e,
      { isSelected, isGroupRow, rowId },
    ) => {
      if (!isSelected && !isGroupRow) onSelectedRowsChange?.([rowId])
      return undefined
    }
    return [selectRow, ...rowContextMenuBuilders]
  }, [rowContextMenuBuilders, onSelectedRowsChange, selectOnContextMenu, isLoading])

  return (
    <Styled.Wrapper
      className={clsx('records-table', { selectable: !!onSelectedRowsChange }, className)}
      style={style}
      aria-busy={isLoading || undefined}
    >
      <ListTable
        {...props}
        variant="data"
        ariaLabel={ariaLabel}
        data={tableData}
        columns={tableColumns}
        defaultColumnVisibility={columnVisibility}
        getRowId={(row) => {
          if (isLoadingRow(row)) return row.__recordsTableLoading
          return isListTableGroupRow(row) ? row.id : getRowId(row)
        }}
        getRowClassName={(row) => {
          if (isLoadingRow(row)) return 'loading shimmer-light'
          return isListTableGroupRow(row) ? undefined : getRowClassName?.(row)
        }}
        getIsRowInactive={(row) =>
          !isLoadingRow(row) && !isListTableGroupRow(row) && !!getIsRowInactive?.(row)
        }
        editable={false}
        onUpdateRow={noUpdate}
        cellWrapper={null}
        enableExpanding={!!getGroup}
        expanded={expanded}
        onExpandedChange={handleExpandedChange}
        enableColumnResizing
        columnSizing={state.sizing ?? {}}
        onColumnSizingChange={(sizing) => setState({ sizing })}
        columnOrder={state.order}
        onColumnOrderChange={(order) => setState({ order })}
        onReorderRows={onReorderRows}
        enableSorting={enableSorting && !isLoading}
        sorting={activeSorting}
        onSortingChange={onSortingChange ?? ((next) => setState({ sorting: next }))}
        toggleOnClick={toggleOnClick}
        selectedRows={selectedRows}
        onSelectedRowsChange={isLoading ? undefined : onSelectedRowsChange}
        rowContextMenuBuilders={menuBuilders}
      />
      {!isLoading && !data.length && emptyMessage && (
        <Styled.EmptyMessage>{emptyMessage}</Styled.EmptyMessage>
      )}
    </Styled.Wrapper>
  )
}
