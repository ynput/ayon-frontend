import {
  ColumnDef,
  ColumnOrderState,
  Row,
  ColumnSizingState,
  ExpandedState,
  RowData,
  SortingState,
  VisibilityState,
} from '@tanstack/react-table'
import { ContextMenuItemType } from '../ContextMenu'
import { CellWrapperRenderer } from './ListTableCell'
import type { SummaryFooterState } from '../ProjectTreeTable/components/SummaryFooter'
import { ListTableColumnAttributeData, ListTableDataTypeWidgets } from './ListTableWidgets'

export type ListTableGroupDisplay = {
  value?: unknown
  label?: string
  icon?: string
  color?: string
  /** a user name: the group shows the user's avatar, e.g. when grouped by author */
  user?: string
  sortValue?: string | number
  sortIndex?: number
}

export type ListTableGroupingPathItem = unknown | ListTableGroupDisplay

export type ListTableRowContextMenuContext<TData extends RowData> = {
  rowId: string
  rowIndex: number
  row: Row<TData>
  selectedRows: string[]
  isSelected: boolean
  isGroupRow: boolean
  groupColumnId?: string
  groupValue?: unknown
}

export type ListTableRowDoubleClickContext<TData extends RowData> = {
  rowId: string
  rowIndex: number
  row: Row<TData>
  isSelected: boolean
}

export type ListTableRowContextMenuBuilder<TData extends RowData> = (
  e: React.MouseEvent<HTMLTableRowElement>,
  context: ListTableRowContextMenuContext<TData>,
) => ContextMenuItemType | ContextMenuItemType[] | undefined

export type ListTableRowDoubleClickHandler<TData extends RowData> = (
  e: React.MouseEvent<HTMLTableRowElement>,
  context: ListTableRowDoubleClickContext<TData>,
) => void

// Extend TanStack Table Meta to strongly type our mutation and dialog handlers
declare module '@tanstack/react-table' {
  interface ColumnMeta<TData extends RowData, TValue> {
    listTableCustomCell?: boolean
    // This column takes the free width. Without one the last column does.
    listTableGrow?: boolean
    editable?: boolean
  }

  interface TableMeta<TData extends RowData> {
    updateData: (columnId: string, value: unknown, rowId: string) => void
    openViewerDialog?: (row: TData) => void
  }
}

export interface ListTableProps<TData> {
  data: TData[]
  columns: ColumnDef<TData, any>[]
  getRowId?: (originalRow: TData, index: number) => string
  fetchNextPage?: () => void
  hasNextPage?: boolean
  isFetchingNextPage?: boolean
  onUpdateRow: (columnId: string, value: unknown, rowId: string) => void
  onOpenViewer?: (row: TData) => void
  editable?: boolean
  onReorderRows?: (startIndex: number, endIndex: number) => void
  rowContextMenuBuilders?: ListTableRowContextMenuBuilder<TData>[]
  onRowDoubleClick?: ListTableRowDoubleClickHandler<TData>
  selectedRows?: string[]
  onSelectedRowsChange?: (ids: string[]) => void
  multiSelection?: boolean
  // Clicking a selected row deselects it. Off: a click always selects the row and only that one,
  // and clicking a button, link or input inside a row does not select it
  toggleOnClick?: boolean
  // Right-clicking a row outside the selection selects it. The menu gets the row either way.
  selectOnContextMenu?: boolean
  cellWrapper?: CellWrapperRenderer<TData>
  columnAttributeData?: ListTableColumnAttributeData
  dataTypeWidgets?: ListTableDataTypeWidgets<TData>
  // Column reordering
  enableColumnReordering?: boolean
  columnOrder?: ColumnOrderState
  onColumnOrderChange?: (order: ColumnOrderState) => void
  // Column visibility
  enableColumnVisibility?: boolean
  columnVisibility?: VisibilityState
  defaultColumnVisibility?: VisibilityState
  onColumnVisibilityChange?: (visibility: VisibilityState) => void
  // Column resizing
  enableColumnResizing?: boolean
  columnSizing?: ColumnSizingState
  onColumnSizingChange?: (sizing: ColumnSizingState) => void
  // Until a column is resized, narrow the columns a little when that makes them fit in the table
  // (see useFittedColumnSizing). Every column needs an id.
  fitColumns?: boolean
  // Sorting
  enableSorting?: boolean
  sorting?: SortingState
  onSortingChange?: (sorting: SortingState) => void
  // The rows come sorted (by the server): the table shows and changes the sorting, not the rows
  manualSorting?: boolean
  // Scrolls back to the top when it changes: other rows, e.g. of a new filter
  scrollResetKey?: string
  // Expanding
  enableExpanding?: boolean
  expanded?: ExpandedState
  onExpandedChange?: (expanded: ExpandedState) => void
  getIsRowInactive?: (row: TData) => boolean
  getRowClassName?: (row: TData) => string | undefined
  // 'data': compact, flush rows for read only records such as logs. Columns keep their width and
  // the table scrolls sideways when they don't fit.
  variant?: 'default' | 'data'
  // Height of the data variant's rows in px, for cells with inputs
  rowHeight?: number
  // Scroll to the selected row when the selection changes from outside the table
  scrollToSelection?: boolean
  // Name of the table for screen readers
  ariaLabel?: string
  // A row with a summary of each column, always in view under the rows
  footer?: SummaryFooterState
}
