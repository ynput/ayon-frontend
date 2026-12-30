import { useMemo, useRef } from 'react'
import {
  CellContext,
  ColumnDef,
  ColumnDefTemplate,
  RowData,
  SortingState,
} from '@tanstack/react-table'
import clsx from 'clsx'
import { ListTable } from './ListTable'
import type { ListTableProps } from './ListTable.types'
import * as Styled from './RecordsTable.styled'
import { RecordsTableState, useRecordsTableState } from './hooks/useRecordsTableState'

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
  | 'onReorderRows'
  | 'enableSorting'
  | 'enableColumnVisibility'
  | 'manualSorting'
  | 'scrollResetKey'
  | 'getIsRowInactive'
  | 'getRowClassName'
  | 'scrollToSelection'
  | 'toggleOnClick'
  | 'selectOnContextMenu'
  | 'rowHeight'
  | 'sorting'
  | 'onSortingChange'
  | 'footer'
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
  /** Widths, order, visibility and sort kept by the page (e.g. in a view) instead of a stateKey */
  tableState?: RecordsTableState
  onTableStateChange?: (change: RecordsTableState) => void
  defaultSorting?: SortingState
  isLoading?: boolean
  /** Other rows are on their way (e.g. of a new filter): the last ones stay, faded */
  isStale?: boolean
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
  tableState,
  onTableStateChange,
  defaultSorting = [],
  selectOnContextMenu = true,
  isLoading = false,
  isStale = false,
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
  ...props
}: RecordsTableProps<TData>) => {
  const [localState, setLocalState] = useRecordsTableState(stateKey)
  const state = tableState ?? localState
  const setState = onTableStateChange ?? setLocalState

  const tableColumns = useStableCells(columns)

  // ListTable hides columns that have no default
  const defaultColumnVisibility = useMemo(
    () => Object.fromEntries(columns.map((column) => [column.id as string, true])),
    [columns],
  )

  const tableData = useMemo(
    () =>
      isLoading
        ? Array.from(
            { length: loadingRows },
            (_, i) => ({ __recordsTableLoading: `loading-${i}` } as TData),
          )
        : data,
    [data, isLoading, loadingRows],
  )

  return (
    <Styled.Wrapper
      className={clsx(
        'records-table',
        { selectable: !!onSelectedRowsChange, stale: isStale },
        className,
      )}
      style={style}
      aria-busy={isLoading || isStale || undefined}
    >
      <ListTable
        {...props}
        variant="data"
        ariaLabel={ariaLabel}
        data={tableData}
        columns={tableColumns}
        defaultColumnVisibility={defaultColumnVisibility}
        columnVisibility={state.visibility ?? {}}
        onColumnVisibilityChange={(visibility) => setState({ visibility })}
        getRowId={(row) => (isLoadingRow(row) ? row.__recordsTableLoading : getRowId(row))}
        getRowClassName={(row) =>
          isLoadingRow(row) ? 'loading shimmer-light' : getRowClassName?.(row)
        }
        getIsRowInactive={(row) => !isLoadingRow(row) && !!getIsRowInactive?.(row)}
        editable={false}
        onUpdateRow={noUpdate}
        cellWrapper={null}
        enableExpanding={false}
        enableColumnResizing
        columnSizing={state.sizing ?? {}}
        onColumnSizingChange={(sizing) => setState({ sizing })}
        fitColumns
        columnOrder={state.order}
        onColumnOrderChange={(order) => setState({ order })}
        enableSorting={enableSorting && !isLoading}
        sorting={onSortingChange ? sorting : state.sorting ?? defaultSorting}
        onSortingChange={onSortingChange ?? ((next) => setState({ sorting: next }))}
        toggleOnClick={toggleOnClick}
        selectedRows={selectedRows}
        onSelectedRowsChange={isLoading ? undefined : onSelectedRowsChange}
        selectOnContextMenu={selectOnContextMenu}
        rowContextMenuBuilders={isLoading ? undefined : rowContextMenuBuilders}
      />
      {!isLoading && !data.length && emptyMessage && (
        <Styled.EmptyMessage>{emptyMessage}</Styled.EmptyMessage>
      )}
    </Styled.Wrapper>
  )
}
