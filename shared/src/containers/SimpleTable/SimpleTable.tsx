import {
  FC,
  useMemo,
  useRef,
  MouseEvent as ReactMouseEvent,
  KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react'
import * as Styled from './SimpleTable.styled'
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getExpandedRowModel,
  ColumnDef,
  flexRender,
  Row,
  FilterFn,
  SortingFn,
  sortingFns,
  Table,
  RowData,
  OnChangeFn,
  RowSelectionState,
  functionalUpdate,
  ExpandedState,
} from '@tanstack/react-table'
import { useVirtualizer } from '@tanstack/react-virtual'

import clsx from 'clsx'
import useRowKeydown, { RowKeyboardEvent } from './hooks/useRowKeydown'

import { compareItems } from '@tanstack/match-sorter-utils'
import { parseSearchQuery, matchSearchQuery, toSlicerSearchHaystack } from '@shared/util'
import { useSimpleTableContext } from './context/simple-table'
import { SimpleTableCellTemplate, SimpleTableCellTemplateProps } from './SimpleTableRowTemplate'
import { EmptyPlaceholder } from '@shared/components/EmptyPlaceholder/EmptyPlaceholder'
import { RowPinningState } from '@tanstack/react-table'
import {
  SimpleTableProps,
  SimpleTableRow,
  SimpleTableRowContextMenuBuilder,
} from './SimpleTable.types'
import { useCreateContextMenu } from '../ContextMenu'
import type { TableRowRef } from '@ynput/ayon-addon'
import { useAddonDialogOpen } from '@shared/components/AddonLayout/addonDialogStore'
import { useAddonTableShortcuts } from '@shared/components/AddonLayout/useAddonTableShortcuts'

const toMenuItems = (items: ReturnType<SimpleTableRowContextMenuBuilder>) => {
  if (!items) return []
  return Array.isArray(items) ? items.filter(Boolean) : [items]
}

const toggleRowAndDescendants = <TData,>(row: Row<TData>, expanded: boolean) => {
  row.toggleExpanded(expanded)
  row.subRows.forEach((subRow) => toggleRowAndDescendants(subRow, expanded))
}

// Define a custom fuzzy filter function that will apply ranking info to rows (using match-sorter utils)
const fuzzyFilter: FilterFn<any> = (row, columnId, searchValue: string[][], addMeta) => {
  const cellValue = row.getValue(columnId)
  // convert non-string cell values to string
  let searchString =
    typeof cellValue === 'string'
      ? cellValue
      : Array.isArray(cellValue)
      ? cellValue.join(' ')
      : JSON.stringify(cellValue)

  // combine label, parents and the row's own search text into a single string for searching if columnId is 'label'
  if (columnId === 'label') {
    searchString = toSlicerSearchHaystack(
      row.original.label,
      row.original.name,
      row.original.parents,
    )
    if (row.original.searchText) searchString += ` ${row.original.searchText}`
  }

  // searchValue is already parsed into OR/AND groups by resolveFilterValue
  const itemRank = matchSearchQuery(searchString, searchValue)
  addMeta({ itemRank })

  return itemRank.passed
}
// parse once per filter pass instead of once per row
fuzzyFilter.resolveFilterValue = parseSearchQuery

// Define a custom fuzzy sort function that will sort by rank if the row has ranking information
const fuzzySort: SortingFn<any> = (rowA, rowB, columnId) => {
  let dir = 0

  // Only sort by rank if the column has ranking information
  if (rowA.columnFiltersMeta[columnId]) {
    dir = compareItems(
      rowA.columnFiltersMeta[columnId]?.itemRank!,
      rowB.columnFiltersMeta[columnId]?.itemRank!,
    )
  }

  // Provide an alphanumeric fallback for when the item ranks are equal
  return dir === 0 ? sortingFns.alphanumeric(rowA, rowB, columnId) : dir
}

// Helper function to get row range for shift-selection
// Operates on the provided list of rows (e.g., filtered and sorted rows)
function getRowRange<TData extends RowData>(
  rows: Array<Row<TData>>,
  idA: string,
  idB: string,
): Array<Row<TData>> {
  let indexA = -1
  let indexB = -1

  for (let i = 0; i < rows.length; i++) {
    if (rows[i].id === idA) indexA = i
    if (rows[i].id === idB) indexB = i
    if (indexA !== -1 && indexB !== -1) break
  }

  if (indexA === -1 || indexB === -1) return [] // One or both IDs not found

  const start = Math.min(indexA, indexB)
  const end = Math.max(indexA, indexB)

  return rows.slice(start, end + 1)
}

const SimpleTable: FC<SimpleTableProps> = ({
  ariaLabel,
  data = [],
  isLoading,
  error,
  emptyMessage,
  emptyIcon,
  isExpandable,
  isMultiSelect = true,
  enableClickToDeselect = true,
  enableNonFolderIndent = true,
  forceUpdateTable,
  globalFilter,
  meta,
  rowHeight,
  imgRatio,
  imgPosition,
  onScrollBottom,
  scrollToRowId,
  focusScrolledRow = true,
  onRename,
  renamingId,
  renameInitialValue,
  onSubmitRename,
  onCancelRename,
  onRowDoubleClick,
  onRowOptionClick,
  rowContextMenuBuilders = [],
  addonShortcuts,
  children,
  pt,
  fitContent,
  rowIdPrefix,
  ...props
}) => {
  const {
    rowSelection,
    expanded,
    setExpanded,
    onExpandedChange,
    onRowSelectionChange,
    rowPinning,
    onRowPinningChange,
  } = useSimpleTableContext()
  const lastSelectedIdRef = useRef<string | null>(null)
  const tableRef = useRef<Table<SimpleTableRow> | null>(null)
  // read via ref so the memoized arrow-nav callback sees the current prefix after a dimension change
  const rowIdPrefixRef = useRef(rowIdPrefix)
  rowIdPrefixRef.current = rowIdPrefix
  const toDomId = (id: string) => (rowIdPrefixRef.current ? `${rowIdPrefixRef.current}-${id}` : id)
  const [showRowContextMenu] = useCreateContextMenu()

  // Refs for values used inside the columns memo.
  // Assigning synchronously (not via useEffect) means the cell function always reads
  // the latest value at render time, while the columns memo itself has a minimal dep
  // array and stays as a stable reference — critical because flexRender calls
  // React.createElement with the cell function, so a new reference = remount = broken dblclick.
  const onRowDoubleClickRef = useRef(onRowDoubleClick)
  onRowDoubleClickRef.current = onRowDoubleClick
  const renamingIdRef = useRef(renamingId)
  renamingIdRef.current = renamingId
  const renameInitialValueRef = useRef(renameInitialValue)
  renameInitialValueRef.current = renameInitialValue
  const onSubmitRenameRef = useRef(onSubmitRename)
  onSubmitRenameRef.current = onSubmitRename
  const onCancelRenameRef = useRef(onCancelRename)
  onCancelRenameRef.current = onCancelRename
  const onRenameRef = useRef(onRename)
  onRenameRef.current = onRename
  const onRowOptionClickRef = useRef(onRowOptionClick)
  onRowOptionClickRef.current = onRowOptionClick

  // stable data reference
  const tableData = useMemo(() => {
    if (!isLoading) return data

    // show loading placeholders
    return Array.from({ length: 10 }, (_, i) => ({
      id: `placeholder-${i}`,
      name: `placeholder-${i}`,
      label: `placeholder-${i}`,
      icon: null,
      img: null,
      subRows: [],
      data: {
        id: `placeholder-${i}`,
      },
    }))
  }, [isLoading, data, forceUpdateTable])

  // Define the core selection logic using useCallback for stability
  const handleSelectionLogic = useCallback(
    (
      tableInstance: Table<SimpleTableRow>,
      rowId: string,
      isShift: boolean,
      isCtrlOrMeta: boolean,
    ): RowSelectionState => {
      const currentId = rowId
      const rowModel = tableInstance.getRowModel()
      const visibleRows = rowModel.rows
      const currentRow = rowModel.rowsById[currentId]
      const currentSelection = tableInstance.getState().rowSelection || {}

      if (!currentRow) return { ...currentSelection }

      // Prevent selection of disabled rows
      if (currentRow.original.isDisabled) {
        return { ...currentSelection }
      }

      // If click-to-deselect is enabled and only one row is selected and it's the current row
      if (
        enableClickToDeselect &&
        !isShift &&
        !isCtrlOrMeta &&
        Object.keys(currentSelection).length === 1 &&
        currentSelection[currentId]
      ) {
        tableInstance.setRowSelection({})
        lastSelectedIdRef.current = null
        return {}
      }

      let nextSelection: RowSelectionState
      if (isMultiSelect && isShift && lastSelectedIdRef.current) {
        const lastId = lastSelectedIdRef.current
        const rowsToToggle = getRowRange(visibleRows, currentId, lastId)

        if (rowsToToggle.length === 0) {
          nextSelection = { ...currentSelection, [currentId]: true }
        } else {
          nextSelection = { ...currentSelection }
          rowsToToggle.forEach((r) => (nextSelection[r.id] = true))
        }
      } else if (isMultiSelect && isCtrlOrMeta) {
        // write a concrete object from live state; toggleSelected()'s functional updater runs
        // against a stale rowSelection closure and drops the other selected rows
        nextSelection = { ...currentSelection }
        if (nextSelection[currentId]) {
          delete nextSelection[currentId]
        } else {
          nextSelection[currentId] = true
        }
      } else {
        // If it's already selected and it's the only one, don't update selection to avoid unnecessary re-renders
        nextSelection = { ...currentSelection }
        if (!(Object.keys(nextSelection).length === 1 && nextSelection[currentId])) {
          nextSelection = { [currentId]: true }
        }
      }
      tableInstance.setRowSelection(nextSelection)
      lastSelectedIdRef.current = currentId
      return nextSelection
    },
    [isMultiSelect, enableClickToDeselect],
  )

  // Callback for useRowKeydown's handleRowSelect prop
  // Uses tableRef to access the table instance, avoiding direct dependency on 'table' variable at definition time
  const handleRowSelectForKeydown = useCallback(
    (
      event: RowKeyboardEvent, // Use the specific keyboard event type from the hook
      selectedRow: Row<SimpleTableRow>,
    ) => {
      if (!tableRef.current) {
        console.warn('tableRef not yet available in handleRowSelectForKeydown')
        return
      }

      // Extract modifier keys from the event
      const isShiftKey = event.shiftKey
      const isCtrlKey = event.ctrlKey || event.metaKey

      handleSelectionLogic(
        tableRef.current, // Pass the main table instance
        selectedRow.id,
        isShiftKey,
        isCtrlKey,
      )
    },
    [handleSelectionLogic], // Depends only on handleSelectionLogic
  )

  // Handle arrow key navigation
  const handleArrowNavigation = useCallback(
    (direction: 'up' | 'down', currentRow: Row<SimpleTableRow>, event: RowKeyboardEvent) => {
      if (!tableRef.current) return

      // Use the row model which respects expanded state, not filtered model
      const visibleRows = tableRef.current.getRowModel().rows
      const currentIndex = visibleRows.findIndex((r) => r.id === currentRow.id)

      if (currentIndex === -1) return

      let nextIndex = direction === 'down' ? currentIndex + 1 : currentIndex - 1

      // Check bounds
      if (nextIndex < 0 || nextIndex >= visibleRows.length) return

      // Skip disabled rows
      while (nextIndex >= 0 && nextIndex < visibleRows.length) {
        const nextRow = visibleRows[nextIndex]
        if (!nextRow.original.isDisabled) {
          // Found a valid row
          // Select the next row
          handleSelectionLogic(
            tableRef.current,
            nextRow.id,
            event.shiftKey,
            event.ctrlKey || event.metaKey,
          )

          // Focus the next row's cell. Scope to this table's container: row ids are
          // entity ids that can also exist in other SimpleTables on the page (slicer),
          // so a document-wide getElementById would steal focus to a duplicate.
          requestAnimationFrame(() => {
            const container = tableContainerRef.current
            const nextRowElement = container
              ? container.querySelector(`#${CSS.escape(toDomId(nextRow.id))}`)
              : document.getElementById(toDomId(nextRow.id))
            const nextCell = nextRowElement?.querySelector('[tabindex="0"]') as HTMLElement
            if (nextCell) {
              nextCell.focus()
              nextCell.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
            }
          })
          return
        }
        // Move to next row if current is disabled
        nextIndex = direction === 'down' ? nextIndex + 1 : nextIndex - 1
      }
    },
    [handleSelectionLogic],
  )

  // handleRenameForKeydown reads from onRenameRef so it has empty deps and is
  // permanently stable — keeping handleRowKeyDown and therefore columns stable.
  const handleRenameForKeydown = useCallback(
    (e: RowKeyboardEvent, row: Row<SimpleTableRow>) => {
      if (!onRenameRef.current) return false
      if (!row.original.isDisabled) onRenameRef.current(row.id, row)
      return true
    },
    [], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const { handleRowKeyDown } = useRowKeydown<SimpleTableRow>({
    handleRowSelect: handleRowSelectForKeydown,
    handleArrowNavigation,
    handleRename: handleRenameForKeydown,
  })

  const columns = useMemo<ColumnDef<SimpleTableRow>[]>(
    () => [
      {
        accessorKey: 'label',
        header: undefined,
        filterFn: 'fuzzy',
        sortingFn: fuzzySort, //sort by fuzzy rank (falls back to alphanumeric)
        cell: ({ row, getValue, table: cellTableInstance }) => {
          const cellMeta = cellTableInstance.options.meta

          const handleCellClick = (event: ReactMouseEvent<HTMLElement, MouseEvent>) => {
            // Prevent row selection if clicking on an interactive element within the cell
            if (
              event.target instanceof HTMLInputElement ||
              event.target instanceof HTMLButtonElement ||
              event.target instanceof HTMLTextAreaElement ||
              event.target instanceof HTMLSelectElement ||
              event.target instanceof HTMLAnchorElement ||
              (event.target as HTMLElement).closest('button, a, input, textarea, select')
            ) {
              return
            }
            // Keep an already-selected row selected for a plain option click.
            // Modifier clicks still go through the normal range/toggle selection path.
            const preserveSelection =
              event.altKey &&
              row.getIsSelected() &&
              !event.shiftKey &&
              !event.ctrlKey &&
              !event.metaKey
            const nextSelection: RowSelectionState = !preserveSelection
              ? handleSelectionLogic(
                  cellTableInstance, // Pass the cell's table instance
                  row.id,
                  event.shiftKey,
                  event.ctrlKey || event.metaKey,
                )
              : cellTableInstance.getState().rowSelection || {}
            if (event.altKey) {
              onRowOptionClickRef.current?.(row.original, Object.keys(nextSelection))
            }
          }

          const props: SimpleTableCellTemplateProps & {
            onClick?: (event: ReactMouseEvent<HTMLElement, MouseEvent>) => void
            onDoubleClick?: (event: ReactMouseEvent<HTMLElement, MouseEvent>) => void
            'data-tooltip'?: string
          } = {
            className: clsx(row.original.className, {
              selected: row.getIsSelected(),
              loading: cellMeta?.isLoading,
              disabled: row.original.isDisabled, // you can't select disabled rows
              inactive: row.original.inactive, // false: archived items but still selectable
            }),
            'data-tooltip': row.original.tooltip,
            onKeyDown: (e) => {
              if (e.target instanceof HTMLInputElement) return
              // a focused button in the row gets its own Enter and Space
              if (
                ['Enter', ' '].includes(e.key) &&
                (e.target as HTMLElement).closest('button, a')
              ) {
                e.stopPropagation()
                return
              }
              // Corrected typo: handleRowKeydown -> handleRowKeyDown
              handleRowKeyDown(e, row)
            },
            depth: row.depth,
            tabIndex: cellMeta?.isLoading ? undefined : 0,
            value: getValue<string>(),
            parents: row.original.parents,
            icon: row.original.icon || undefined,
            iconColor: row.original.iconColor,
            iconFilled: row.original.iconFilled,
            img: row.original.img,
            imgShape: row.original.imgShape,
            imgRatio: imgRatio,
            imgPosition: imgPosition,
            isRowExpandable: row.getCanExpand(),
            enableNonFolderIndent,
            isRowExpanded: row.getIsExpanded(),
            isTableExpandable: cellMeta?.isExpandable,
            onExpandClick: (event?: { altKey: boolean }) => {
              if (event?.altKey) {
                toggleRowAndDescendants(row, !row.getIsExpanded())
              } else {
                row.toggleExpanded()
              }
            },
            startContent: row.original.startContent,
            endContent: row.original.endContent,
            badge: row.original.badge,
            isDisabled: row.original.isDisabled,
            disabledMessage: row.original.disabledMessage,
            isRenaming: row.id === renamingIdRef.current,
            renameInitialValue:
              row.id === renamingIdRef.current ? renameInitialValueRef.current : undefined,
            onSubmitRename: onSubmitRenameRef.current
              ? (v) => onSubmitRenameRef.current!(row.id, v)
              : undefined,
            onCancelRename: onCancelRenameRef.current,
            ...pt?.cell,
            onClick: handleCellClick, // Added onClick handler
            onDoubleClick: (e) => onRowDoubleClickRef.current?.(row.id, row),
          }

          // Use children function if provided, otherwise default to SimpleTableCellTemplate
          return cellMeta?.children ? (
            cellMeta.children(props, row, cellTableInstance)
          ) : (
            <SimpleTableCellTemplate {...props} {...pt?.cell} />
          )
        },
      },
    ],
    [
      forceUpdateTable,
      handleSelectionLogic,
      handleRowKeyDown,
      enableClickToDeselect,
      enableNonFolderIndent,
      imgRatio,
      imgPosition,
    ],
  )

  const handleRowSelectionChangeCallback: OnChangeFn<RowSelectionState> = useCallback(
    (updater) => {
      onRowSelectionChange(functionalUpdate(updater, rowSelection))
    },
    [onRowSelectionChange],
  )

  const handleRowPinningChangeCallback: OnChangeFn<RowPinningState> = useCallback(
    (updater) => {
      onRowPinningChange?.(functionalUpdate(updater, rowPinning || {}))
    },
    [onRowPinningChange],
  )

  // While searching, folders have their own expanded state and the stored one comes back when the
  // search is cleared. Rows that newly show up in the results open their parents, so matches inside
  // collapsed folders show. Other folders the user collapses stay collapsed while they type.
  const isSearching = !!globalFilter
  const [searchExpanded, setSearchExpanded] = useState<ExpandedState>({})
  const searchRowIdsRef = useRef<Set<string>>(new Set())

  const handleExpandedChange = useCallback(
    (updater: any) => {
      if (isSearching) {
        setSearchExpanded((old) => functionalUpdate(updater, old))
        return
      }
      setExpanded?.((old) => {
        const newExpanded = updater instanceof Function ? updater(old) : updater
        onExpandedChange?.(newExpanded)
        return newExpanded
      })
    },
    [setExpanded, isSearching],
  )

  const table = useReactTable({
    data: tableData,
    columns,
    state: {
      expanded: isSearching ? searchExpanded : expanded,
      rowSelection,
      globalFilter,
      rowPinning,
    },
    onRowSelectionChange: handleRowSelectionChangeCallback,
    onRowPinningChange: handleRowPinningChangeCallback,
    filterFns: {
      fuzzy: fuzzyFilter,
    },
    globalFilterFn: 'fuzzy',
    enableRowSelection: true, //enable row selection for all rows
    enableRowPinning: !!onRowPinningChange,
    getRowId: (row) => row.id,
    enableSubRowSelection: false, //disable sub row selection
    onExpandedChange: handleExpandedChange,
    getSubRows: (row) => row.subRows,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    filterFromLeafRows: true,
    // debugTable: true,
    // @ts-expect-error: updateData is not required
    meta: useMemo(
      () => ({
        isExpandable: !!isExpandable,
        isLoading: isLoading,
        children: children,
        ...meta,
      }),
      [isExpandable, isLoading, children, meta],
    ),
  })

  // open the parents of rows new to the results, before paint so the search never shows them closed
  const searchRows = isSearching ? table.getFilteredRowModel().flatRows : null
  useLayoutEffect(() => {
    if (!searchRows) {
      searchRowIdsRef.current = new Set()
      setSearchExpanded((old) => (old !== true && !Object.keys(old).length ? old : {}))
      return
    }
    const toOpen: Record<string, boolean> = {}
    for (const row of searchRows) {
      if (searchRowIdsRef.current.has(row.id)) continue
      for (const parent of row.getParentRows()) toOpen[parent.id] = true
    }
    searchRowIdsRef.current = new Set(searchRows.map((row) => row.id))
    if (!Object.keys(toOpen).length) return
    setSearchExpanded((old) => (old === true ? old : { ...old, ...toOpen }))
  }, [searchRows])

  // Update tableRef whenever the table instance changes.
  // This ensures handleRowSelectForKeydown uses the current table instance.
  useEffect(() => {
    tableRef.current = table
  }, [table])

  const { rows } = table.getRowModel()

  const handleRowContextMenu = useCallback(
    (rowId: string, rowIndex: number, e: ReactMouseEvent<HTMLTableRowElement>) => {
      if (!tableRef.current || isLoading) return
      const row = rows[rowIndex]
      if (!row || row.original === undefined) return

      e.preventDefault()
      e.stopPropagation()

      const selectedIds = Object.keys(rowSelection)
      const isSelected = selectedIds.includes(rowId)
      const nextSelectedRows = isSelected ? selectedIds : [rowId]

      const menuItems = rowContextMenuBuilders.flatMap((builder) =>
        toMenuItems(
          builder(e as any, {
            rowId,
            rowIndex,
            row,
            selectedRows: nextSelectedRows,
            selectedTableRows: nextSelectedRows
              .map((selectedRowId) => table.getRowModel().rowsById[selectedRowId])
              .filter((selectedRow): selectedRow is Row<SimpleTableRow> => !!selectedRow),
            isSelected,
          }),
        ),
      )

      if (menuItems.length > 0) {
        showRowContextMenu(e as any, menuItems)
      }
    },
    [rowContextMenuBuilders, rows, rowSelection, showRowContextMenu, isLoading],
  )

  //The virtualizer needs to know the scrollable container element
  const tableContainerRef = useRef<HTMLDivElement>(null)

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    estimateSize: () => rowHeight || 34, //estimate row height for accurate scrollbar dragging
    getScrollElement: () => tableContainerRef.current,
    //measure dynamic row height, except in firefox because it measures table border height incorrectly
    measureElement: rowHeight
      ? () => rowHeight
      : typeof window !== 'undefined' && navigator.userAgent.indexOf('Firefox') === -1
      ? // not the bounding rect: a dialog that zooms in while it opens makes it too small
        (element) => (element as HTMLElement).offsetHeight
      : undefined,
    overscan: 5,
  })

  // scroll to a row once and focus it, so the arrow keys move on from there
  const scrolledToRowIdRef = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!scrollToRowId || scrolledToRowIdRef.current === scrollToRowId) return
    const index = rows.findIndex((row) => row.id === scrollToRowId)
    if (index < 0) return
    scrolledToRowIdRef.current = scrollToRowId
    lastSelectedIdRef.current = scrollToRowId
    // wait for the virtualizer to render the row. Scroll again until it does: a scroll requested
    // while the table is still settling (a dialog opening, rows being measured) can be dropped
    const scrollUntilRendered = (attemptsLeft: number) => {
      rowVirtualizer.scrollToIndex(index, { align: 'center' })
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const rowElement = tableContainerRef.current?.querySelector(
            `#${CSS.escape(toDomId(scrollToRowId))}`,
          )
          if (!rowElement) {
            // stop once the table is gone
            if (attemptsLeft > 0 && tableContainerRef.current) scrollUntilRendered(attemptsLeft - 1)
            return
          }
          if (!focusScrolledRow) return
          const cell = rowElement.querySelector('[tabindex="0"]') as HTMLElement | null
          cell?.focus({ preventScroll: true })
        }),
      )
    }
    scrollUntilRendered(10)
  }, [scrollToRowId, rows, rowVirtualizer, focusScrolledRow])

  // Memoize the ref callback to prevent infinite re-renders
  const measureElementRef = useCallback(
    (node: HTMLElement | null) => {
      if (node) {
        rowVirtualizer.measureElement(node)
      }
    },
    [rowVirtualizer],
  )

  const lastScrollTopRef = useRef(0)

  // Handle scroll to bottom detection
  const handleScroll = useCallback(
    (event: React.UIEvent<HTMLDivElement>) => {
      if (!onScrollBottom) return

      const target = event.currentTarget
      const { scrollTop, scrollHeight, clientHeight } = target

      // horizontal scroll must not load more rows
      if (scrollTop === lastScrollTopRef.current) return
      lastScrollTopRef.current = scrollTop

      // Check if we're near the bottom (within 100px)
      const isNearBottom = scrollHeight - scrollTop - clientHeight < 100

      if (isNearBottom && !isLoading) {
        onScrollBottom()
      }
    },
    [onScrollBottom, isLoading],
  )

  // addon shortcuts: the row keys above stop their own keys, so only the others get here
  const { hasShortcuts, handleShortcut } = useAddonTableShortcuts(addonShortcuts?.table)
  const addonDialog = useAddonDialogOpen()
  const handleContainerKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    props.onKeyDown?.(e)
    const target = e.target as HTMLElement
    if (!hasShortcuts || addonDialog || e.defaultPrevented) return
    if (['INPUT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable) return
    const domId = target.closest('tr')?.id
    if (!domId) return
    const rowId = rowIdPrefix ? domId.slice(rowIdPrefix.length + 1) : domId

    handleShortcut(e, () => {
      const { rowsById } = table.getRowModel()
      const toRow = (id: string): TableRowRef | undefined => {
        const row = rowsById[id]?.original
        if (!row) return undefined
        const { entityType } = row.data
        return {
          id: row.id,
          entityType: typeof entityType === 'string' ? entityType : undefined,
          name: row.name,
          label: row.label,
          data: row.data,
        }
      }
      // the selected rows when the key was pressed in one of them, else its row
      const selected = Object.keys(rowSelection).filter((id) => rowSelection[id])
      const rowIds = selected.includes(rowId) ? selected : [rowId]
      return {
        projectName: addonShortcuts?.projectName ?? null,
        rows: rowIds.flatMap((id) => toRow(id) || []),
        focused: { rowId },
        cells: [],
      }
    })
  }

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // if the click is outside of any row, clear selection
    if (enableClickToDeselect && !(e.target as HTMLElement).closest('tr')) {
      table.setRowSelection({})
      lastSelectedIdRef.current = null
    }
  }

  return (
    <>
      <Styled.TableContainer
        ref={tableContainerRef}
        onScroll={handleScroll}
        onClick={handleContainerClick}
        {...props}
        onKeyDown={handleContainerKeyDown}
        className={clsx(props.className, { isLoading, fitContent })}
      >
        {!error && (
          <table
            role={ariaLabel && 'grid'}
            aria-label={ariaLabel}
            aria-multiselectable={ariaLabel && isMultiSelect ? true : undefined}
          >
            <tbody
              style={{
                height: `${rowVirtualizer?.getTotalSize()}px`, //tells scrollbar how big the table is
              }}
            >
              {rowVirtualizer?.getVirtualItems().map((virtualRow) => {
                const row = rows[virtualRow.index] as Row<SimpleTableRow>
                return (
                  <tr
                    data-index={virtualRow.index} //needed for dynamic row height measurement
                    ref={measureElementRef} //measure dynamic row height
                    key={row.id}
                    id={toDomId(row.id)}
                    role={ariaLabel && 'row'}
                    aria-selected={isLoading ? undefined : row.getIsSelected()}
                    onContextMenu={(e) => handleRowContextMenu(row.id, virtualRow.index, e)}
                    {...pt?.row}
                    style={{
                      transform: `translateY(${virtualRow.start}px)`, //this should always be a `style` as it changes on scroll
                      ...pt?.row?.style, // custom styles to be passed
                    }}
                  >
                    {row.getVisibleCells().map((cell) => {
                      return (
                        <td key={cell.id} role={ariaLabel && 'gridcell'}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        {!!error && <EmptyPlaceholder error={error} />}
        {!error && !isLoading && !rows.length && emptyMessage && (
          <EmptyPlaceholder icon={emptyIcon} message={emptyMessage} />
        )}
      </Styled.TableContainer>
    </>
  )
}

export default SimpleTable
