import React, { useCallback, useEffect, useId, useRef, useMemo, useState } from 'react'
import clsx from 'clsx'
import {
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  getSortedRowModel,
  type RowData,
  SortingState,
  VisibilityState,
  ColumnSizingState,
  ExpandedState,
  useReactTable,
} from '@tanstack/react-table'
import { checkColumnVisibility, ensureAtLeastOneVisibleColumn } from '../ProjectTreeTable/utils'
import { useVirtualizer } from '@tanstack/react-virtual'
import {
  closestCenter,
  defaultDropAnimationSideEffects,
  DndContext,
  DragOverlay,
} from '@dnd-kit/core'
import { restrictToHorizontalAxis, restrictToVerticalAxis } from '@dnd-kit/modifiers'
import {
  horizontalListSortingStrategy,
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { DraggableRow } from './ListTableRow'
import { getListTableRowId } from './ListTableWidgets'
import { RowCells } from './ListTableCell'
import * as Styled from './ListTable.styled'
import { SortableTHComponent } from './ListTableHeader'
import { ListTableFooter } from './ListTableFooter'
import { useTableColumnOrder } from './hooks/useTableColumnOrder'
import { useTableSelection } from './hooks/useTableSelection'
import { useTableEditing } from './hooks/useTableEditing'
import { useTableDnd } from './hooks/useTableDnd'
import { useColumnWidthVars } from './hooks/useColumnWidthVars'
import { useFittedColumnSizing } from './hooks/useFittedColumnSizing'
import { useCreateContextMenu } from '../ContextMenu'
import { SUMMARY_FOOTER_HEIGHT } from '../ProjectTreeTable/components/SummaryFooter.styled'
import { isCustomGroupRowValue } from './ListTableGroupRowHelpers'
import type { ListTableProps } from './ListTable.types'

export type {
  ListTableGroupDisplay,
  ListTableGroupingPathItem,
  ListTableProps,
  ListTableRowDoubleClickContext,
  ListTableRowDoubleClickHandler,
  ListTableRowContextMenuBuilder,
  ListTableRowContextMenuContext,
} from './ListTable.types'

const toMenuItems = (
  items: ReturnType<NonNullable<ListTableProps<RowData>['rowContextMenuBuilders']>[number]>,
) => {
  if (!items) return []
  return Array.isArray(items) ? items.filter(Boolean) : [items]
}

export function ListTable<TData extends RowData>({
  data,
  columns,
  getRowId,
  fetchNextPage,
  hasNextPage,
  isFetchingNextPage,
  onUpdateRow,
  onOpenViewer,
  editable = true,
  onReorderRows,
  rowContextMenuBuilders = [],
  onRowDoubleClick,
  selectedRows = [],
  onSelectedRowsChange,
  multiSelection = false,
  toggleOnClick = true,
  selectOnContextMenu = false,
  cellWrapper,
  columnAttributeData,
  dataTypeWidgets,
  enableColumnReordering = false,
  columnOrder: columnOrderProp,
  onColumnOrderChange,
  enableColumnVisibility = false,
  columnVisibility: columnVisibilityProp,
  defaultColumnVisibility,
  onColumnVisibilityChange,
  enableColumnResizing = false,
  columnSizing: columnSizingProp,
  onColumnSizingChange,
  fitColumns = false,
  enableSorting = false,
  sorting: sortingProp,
  onSortingChange,
  manualSorting = false,
  scrollResetKey,
  enableExpanding = true,
  expanded: expandedProp,
  onExpandedChange,
  getIsRowInactive,
  getRowClassName,
  variant = 'default',
  rowHeight: dataRowHeight = Styled.DATA_ROW_HEIGHT,
  scrollToSelection = false,
  ariaLabel,
  footer,
}: ListTableProps<TData>) {
  const tableId = useId()
  const [sortingLocal, setSortingLocal] = useState<SortingState>([])
  const [columnVisibilityLocal, setColumnVisibilityLocal] = useState<VisibilityState>({})
  const [columnSizingLocal, setColumnSizingLocal] = useState<ColumnSizingState>({})
  const [expandedLocal, setExpandedLocal] = useState<ExpandedState>({})
  const tableContainerRef = useRef<HTMLDivElement>(null)
  const [showRowContextMenu] = useCreateContextMenu()

  // Use controlled sorting if provided, otherwise internal state
  const sorting = sortingProp ?? sortingLocal

  const handleSortingChange = (updater: SortingState | ((prev: SortingState) => SortingState)) => {
    const next = typeof updater === 'function' ? updater(sorting) : updater
    setSortingLocal(next)
    onSortingChange?.(next)
  }

  // Use controlled expanded state if provided, otherwise internal state
  const expanded = expandedProp ?? expandedLocal

  const handleExpandedChange = (
    updater: ExpandedState | ((prev: ExpandedState) => ExpandedState),
  ) => {
    const next = typeof updater === 'function' ? updater(expanded) : updater
    setExpandedLocal(next)
    onExpandedChange?.(next)
  }

  // Use controlled column visibility if provided, otherwise internal state
  const columnVisibility = columnVisibilityProp ?? columnVisibilityLocal
  const handleColumnVisibilityChange = (
    updater: VisibilityState | ((prev: VisibilityState) => VisibilityState),
  ) => {
    const nextFull = typeof updater === 'function' ? updater(resolvedColumnVisibility) : updater

    // Calculate sparse version: only keys that are different from defaults
    const sparseNext: VisibilityState = {}
    Object.keys(nextFull).forEach((key) => {
      const defaultValue = checkColumnVisibility({}, key, defaultColumnVisibility)
      if (nextFull[key] !== defaultValue) {
        sparseNext[key] = nextFull[key]
      }
    })

    setColumnVisibilityLocal(sparseNext)
    onColumnVisibilityChange?.(sparseNext)
  }

  const resolvedColumnVisibility = useMemo(() => {
    const resolved: VisibilityState = {}
    columns.forEach((col) => {
      // @ts-ignore
      const colId = col.id || col.accessorKey
      if (colId) {
        const isVisible = checkColumnVisibility(columnVisibility, colId, defaultColumnVisibility)
        // if col has an explicit visible property, use it as a fallback
        // @ts-ignore
        const explicitVisible = col.visible
        if (explicitVisible !== undefined && columnVisibility[colId] === undefined) {
          resolved[colId] = explicitVisible
        } else {
          resolved[colId] = isVisible
        }
      }
    })
    return ensureAtLeastOneVisibleColumn(
      resolved,
      columns.map((c) => (c.id || (c as any).accessorKey) as string).filter(Boolean),
    )
  }, [columnVisibility, defaultColumnVisibility, columns])

  // Use controlled column sizing if provided, otherwise internal state
  const savedColumnSizing = columnSizingProp ?? columnSizingLocal
  const visibleColumns = useMemo(
    () => columns.filter(({ id }) => !id || resolvedColumnVisibility[id]),
    [columns, resolvedColumnVisibility],
  )
  const fittedColumnSizing = useFittedColumnSizing(
    tableContainerRef,
    visibleColumns,
    fitColumns && !Object.keys(savedColumnSizing).length,
  )
  const columnSizing = fittedColumnSizing ?? savedColumnSizing
  const handleColumnSizingChange = (
    updater: ColumnSizingState | ((prev: ColumnSizingState) => ColumnSizingState),
  ) => {
    const next = typeof updater === 'function' ? updater(columnSizing) : updater
    setColumnSizingLocal(next)
    onColumnSizingChange?.(next)
  }

  // --- Column order ---
  const { columnOrder, setColumnOrder } = useTableColumnOrder(columns, columnOrderProp)

  // --- Table Instance ---
  const table = useReactTable({
    data,
    columns,
    getRowId,
    state: {
      columnOrder,
      sorting,
      columnVisibility: resolvedColumnVisibility,
      columnSizing,
      expanded,
    },
    filterFns: { fuzzy: () => true }, // Placeholder for fuzzy filtering
    onColumnOrderChange: setColumnOrder,
    onSortingChange: handleSortingChange,
    onColumnVisibilityChange: handleColumnVisibilityChange,
    onColumnSizingChange: handleColumnSizingChange,
    onExpandedChange: handleExpandedChange,
    enableSorting,
    manualSorting,
    enableExpanding,
    columnResizeMode: 'onEnd',
    getCoreRowModel: getCoreRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getSubRows: (row: any) => row.subRows,
    getRowCanExpand: (row) => row.subRows.length > 0,
    meta: {
      updateData: onUpdateRow,
      openViewerDialog: onOpenViewer,
    },
  })

  const { rows } = table.getRowModel()

  // --- Virtualization ---
  const isDataVariant = variant === 'data'
  const rowHeight = isDataVariant ? dataRowHeight : 44
  const rowVirtualizer = useVirtualizer({
    count: hasNextPage ? rows.length + 1 : rows.length,
    getScrollElement: () => tableContainerRef.current,
    estimateSize: () => rowHeight,
    // the sticky header pushes rows down, so a row scrolled in from below needs that much extra,
    // and the footer covers the last ones
    scrollPaddingEnd:
      (isDataVariant ? Styled.DATA_HEADER_HEIGHT : 0) + (footer ? SUMMARY_FOOTER_HEIGHT : 0),
    overscan: isDataVariant ? 12 : 10,
  })

  const virtualRows = rowVirtualizer.getVirtualItems()

  // --- Selection & Keyboard ---
  const { activeRowIndex, selectRow, handleRowClick, handleKeyDown } = useTableSelection({
    rows,
    selectedRows,
    onSelectedRowsChange,
    multiSelection,
    toggleOnClick,
    rowVirtualizer,
    tableContainerRef,
  })

  const selectedRowId = selectedRows.length === 1 ? selectedRows[0] : undefined
  const selectedRowIndex = selectedRowId ? rows.findIndex((row) => row.id === selectedRowId) : -1
  const isSelectedRowLoaded = selectedRowIndex >= 0
  useEffect(() => {
    if (scrollToSelection && isSelectedRowLoaded) {
      rowVirtualizer.scrollToIndex(selectedRowIndex, { align: 'auto' })
    }
    // only when the selection changes: new rows moving the selected one must not move the scroll
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollToSelection, selectedRowId, isSelectedRowLoaded])

  const lastScrollResetKey = useRef(scrollResetKey)
  useEffect(() => {
    if (lastScrollResetKey.current === scrollResetKey) return
    lastScrollResetKey.current = scrollResetKey
    rowVirtualizer.scrollToOffset(0)
  }, [scrollResetKey, rowVirtualizer])

  // Focus stays on the container, so this tells screen readers which row the arrow keys moved to
  const lastActiveRow = rows[activeRowIndex]
  const focusedRowIndex = isSelectedRowLoaded
    ? selectedRowIndex
    : lastActiveRow && selectedRows.includes(lastActiveRow.id)
    ? activeRowIndex
    : -1
  const isFocusedRowRendered = virtualRows.some((item) => item.index === focusedRowIndex)

  const handleRowDoubleClick = useCallback(
    (rowId: string, rowIndex: number, e: React.MouseEvent<HTMLTableRowElement>) => {
      if (!onRowDoubleClick) return

      const row = rows[rowIndex]
      if (!row || row.original === undefined || isCustomGroupRowValue(row.original)) return

      onRowDoubleClick(e, {
        rowId,
        rowIndex,
        row,
        isSelected: selectedRows.includes(rowId),
      })
    },
    [onRowDoubleClick, rows, selectedRows],
  )

  const handleRowContextMenu = useCallback(
    (rowId: string, rowIndex: number, e: React.MouseEvent<HTMLTableRowElement>) => {
      const row = rows[rowIndex]
      if (!row || row.original === undefined) return
      const isGroupRow = isCustomGroupRowValue(row.original)
      let groupContext: { groupColumnId?: string; groupValue?: unknown } = {}
      if (isGroupRow) {
        const customGroupRow = row.original as { __groupColumnId: string; __groupValue: unknown }
        groupContext = {
          groupColumnId: customGroupRow.__groupColumnId,
          groupValue: customGroupRow.__groupValue,
        }
      }

      e.preventDefault()
      e.stopPropagation()

      const isSelected = selectedRows.includes(rowId)
      const nextSelectedRows = isGroupRow || isSelected ? selectedRows : [rowId]
      if (selectOnContextMenu && !isGroupRow && !isSelected) selectRow(rowId)

      const menuItems = rowContextMenuBuilders.flatMap((builder) =>
        toMenuItems(
          builder(e, {
            rowId,
            rowIndex,
            row,
            selectedRows: nextSelectedRows,
            isSelected,
            isGroupRow,
            ...groupContext,
          }),
        ),
      )

      if (menuItems.length > 0) {
        showRowContextMenu(e, menuItems)
      }
    },
    [
      rowContextMenuBuilders,
      rows,
      selectedRows,
      showRowContextMenu,
      selectOnContextMenu,
      selectRow,
    ],
  )

  // --- Editing ---
  const { editingState } = useTableEditing()

  // --- Drag & Drop ---
  const {
    sensors,
    activeRowId,
    activeColumnId,
    handleColumnDragStart,
    handleColumnDragEnd,
    handleColumnDragCancel,
    handleRowDragStart,
    handleRowDragEnd,
    handleRowDragCancel,
  } = useTableDnd({ rows, columnOrder, onReorderRows, setColumnOrder, onColumnOrderChange })

  // Memoize stable callbacks so React.memo on DraggableRow can bail out during column drag
  const callbacks = useMemo(() => ({ onUpdateRow, onOpenViewer }), [onUpdateRow, onOpenViewer])

  // --- CSS variable-based column widths (avoids row re-renders during resize) ---
  const columnSizeVars = useColumnWidthVars(table)

  const isResizingColumn = !!table.getState().columnSizingInfo.isResizingColumn
  // --- Infinite loading ---
  useEffect(() => {
    const [lastItem] = virtualRows.slice(-1)
    if (!lastItem) return
    if (lastItem.index >= rows.length - 1 && hasNextPage && !isFetchingNextPage) {
      fetchNextPage?.()
    }
  }, [hasNextPage, fetchNextPage, rows.length, isFetchingNextPage, virtualRows])

  const activeRow = activeRowId ? rows.find((row) => row.id === activeRowId) : null
  const activeColumnHeader = activeColumnId
    ? table.getHeaderGroups()[0]?.headers.find((h) => h.id === activeColumnId)
    : null

  return (
    <Styled.TableContainer
      ref={tableContainerRef}
      className={clsx({ data: isDataVariant })}
      role="grid"
      aria-label={ariaLabel}
      aria-multiselectable={multiSelection || undefined}
      aria-rowcount={hasNextPage ? -1 : rows.length + 1}
      aria-activedescendant={
        isFocusedRowRendered ? getListTableRowId(tableId, focusedRowIndex) : undefined
      }
      tabIndex={0}
      // while a row is dragged the arrow keys move it, not the selection
      onKeyDown={activeRowId ? undefined : handleKeyDown}
      style={
        {
          '--data-row-height': `${rowHeight}px`,
          cursor: isResizingColumn ? 'col-resize' : undefined,
        } as React.CSSProperties
      }
    >
      <Styled.Table
        role="presentation"
        className={clsx({ 'with-footer': !!footer })}
        style={columnSizeVars as React.CSSProperties}
      >
        {/* Column DndContext — isolated so row useSortable hooks are unaffected during column drag */}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleColumnDragStart}
          onDragEnd={handleColumnDragEnd}
          onDragCancel={handleColumnDragCancel}
          modifiers={[restrictToHorizontalAxis]}
        >
          <Styled.THead role="rowgroup">
            {table.getHeaderGroups().map((headerGroup) => (
              <Styled.HeaderTR key={headerGroup.id} role="row" aria-rowindex={1}>
                <SortableContext
                  items={headerGroup.headers.map((h) => h.id)}
                  strategy={horizontalListSortingStrategy}
                >
                  {headerGroup.headers.map((header) => (
                    <SortableTHComponent
                      key={header.id}
                      header={header}
                      enabled={enableColumnReordering}
                      enableSorting={enableSorting}
                      enableColumnVisibility={enableColumnVisibility}
                      enableColumnResizing={enableColumnResizing}
                    />
                  ))}
                </SortableContext>
              </Styled.HeaderTR>
            ))}
          </Styled.THead>
          <DragOverlay
            dropAnimation={{
              sideEffects: defaultDropAnimationSideEffects({
                styles: { active: { opacity: '0.4' } },
              }),
            }}
          >
            {activeColumnHeader ? (
              <table>
                <thead>
                  <tr>
                    <Styled.DraggedColumnHeader style={{ width: activeColumnHeader.getSize() }}>
                      {activeColumnHeader.isPlaceholder
                        ? null
                        : flexRender(
                            activeColumnHeader.column.columnDef.header,
                            activeColumnHeader.getContext(),
                          )}
                    </Styled.DraggedColumnHeader>
                  </tr>
                </thead>
              </table>
            ) : null}
          </DragOverlay>
        </DndContext>

        {/* Row DndContext — isolated so column drag doesn't trigger row useSortable re-renders */}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleRowDragStart}
          onDragEnd={handleRowDragEnd}
          onDragCancel={handleRowDragCancel}
          modifiers={[restrictToVerticalAxis]}
        >
          <Styled.TBody role="rowgroup" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            <SortableContext
              items={rows.map((row) => row.id)}
              strategy={verticalListSortingStrategy}
            >
              {virtualRows.map((virtualRow) => {
                const isLoaderRow = virtualRow.index > rows.length - 1

                if (isLoaderRow) {
                  return (
                    <Styled.LoaderTR
                      key="loader"
                      role="row"
                      aria-rowindex={virtualRow.index + 2}
                      style={{ transform: `translateY(${virtualRow.start}px)` }}
                    >
                      <td role="gridcell">Loading more data...</td>
                    </Styled.LoaderTR>
                  )
                }

                const row = rows[virtualRow.index]
                return (
                  <DraggableRow
                    key={row.id}
                    tableId={tableId}
                    row={row}
                    columns={columns}
                    virtualRow={virtualRow}
                    isSelected={selectedRows.includes(row.id)}
                    rowIndex={virtualRow.index}
                    onRowClick={handleRowClick}
                    onRowDoubleClick={onRowDoubleClick ? handleRowDoubleClick : undefined}
                    onRowContextMenu={
                      rowContextMenuBuilders.length > 0 ? handleRowContextMenu : undefined
                    }
                    cellWrapper={cellWrapper}
                    columnAttributeData={columnAttributeData}
                    dataTypeWidgets={dataTypeWidgets}
                    editingState={editingState}
                    callbacks={callbacks}
                    editable={editable}
                    isInactive={getIsRowInactive?.(row.original)}
                    rowClassName={getRowClassName?.(row.original)}
                  />
                )
              })}
            </SortableContext>
          </Styled.TBody>
          {/* no drop animation: the row is already where it was dropped, as in the tree table */}
          <DragOverlay dropAnimation={null}>
            {activeRow ? (
              <table style={{ width: '100%' }}>
                <Styled.TBody>
                  <Styled.OverlayTR
                    className={clsx({ inactive: getIsRowInactive?.(activeRow.original) })}
                    style={{ height: rowHeight }}
                  >
                    <RowCells
                      row={activeRow}
                      cellWrapper={cellWrapper}
                      columnAttributeData={columnAttributeData}
                      dataTypeWidgets={dataTypeWidgets}
                      editingState={editingState}
                      callbacks={callbacks}
                      editable={editable}
                    />
                  </Styled.OverlayTR>
                </Styled.TBody>
              </table>
            ) : null}
          </DragOverlay>
        </DndContext>
        {footer && <ListTableFooter table={table} {...footer} />}
      </Styled.Table>
    </Styled.TableContainer>
  )
}
