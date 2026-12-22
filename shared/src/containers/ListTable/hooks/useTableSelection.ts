import { useCallback, useMemo, useRef, useState } from 'react'
import { Row, RowData } from '@tanstack/react-table'
import { Virtualizer } from '@tanstack/react-virtual'

interface UseTableSelectionOptions<TData extends RowData> {
  rows: Row<TData>[]
  selectedRows: string[]
  onSelectedRowsChange?: (ids: string[]) => void
  multiSelection: boolean
  toggleOnClick: boolean
  rowVirtualizer: Virtualizer<HTMLDivElement, Element>
  tableContainerRef: React.RefObject<HTMLDivElement>
}

const isGroupRow = <TData extends RowData>(row: Row<TData>) => {
  return !!row.original && typeof row.original === 'object' && '__listTableGroup' in row.original
}

const isInteractive = (target: EventTarget) =>
  target instanceof Element && !!target.closest('button, a, input, textarea, select, label')

export function useTableSelection<TData extends RowData>({
  rows,
  selectedRows,
  onSelectedRowsChange,
  multiSelection,
  toggleOnClick,
  rowVirtualizer,
  tableContainerRef,
}: UseTableSelectionOptions<TData>) {
  // by id: after a sort, a filter or a reload an index is another row
  const [activeRowId, setActiveRowId] = useState<string>()
  const anchorRowIdRef = useRef<string>()
  const activeRowIndex = useMemo(
    () => (activeRowId === undefined ? -1 : rows.findIndex((row) => row.id === activeRowId)),
    [rows, activeRowId],
  )

  const handleRowClick = useCallback(
    (rowId: string, rowIndex: number, e: React.MouseEvent) => {
      const row = rows[rowIndex]
      if (row && isGroupRow(row)) return
      if (!toggleOnClick && isInteractive(e.target)) return

      const anchorIndex =
        multiSelection && e.shiftKey ? rows.findIndex((r) => r.id === anchorRowIdRef.current) : -1

      if (anchorIndex >= 0) {
        const start = Math.min(anchorIndex, rowIndex)
        const end = Math.max(anchorIndex, rowIndex)
        const rangeIds = rows
          .slice(start, end + 1)
          .filter((candidateRow) => !isGroupRow(candidateRow))
          .map((candidateRow) => candidateRow.id)
        if (e.metaKey || e.ctrlKey) {
          onSelectedRowsChange?.(Array.from(new Set([...selectedRows, ...rangeIds])))
        } else {
          onSelectedRowsChange?.(rangeIds)
        }
      } else if (multiSelection && (e.metaKey || e.ctrlKey)) {
        if (selectedRows.includes(rowId)) {
          onSelectedRowsChange?.(selectedRows.filter((id) => id !== rowId))
        } else {
          onSelectedRowsChange?.([...selectedRows, rowId])
        }
        anchorRowIdRef.current = rowId
      } else if (toggleOnClick && selectedRows.includes(rowId)) {
        onSelectedRowsChange?.(selectedRows.filter((id) => id !== rowId))
      } else {
        onSelectedRowsChange?.([rowId])
        anchorRowIdRef.current = rowId
      }
      setActiveRowId(rowId)
      tableContainerRef.current?.focus()
    },
    [selectedRows, rows, onSelectedRowsChange, multiSelection, toggleOnClick, tableContainerRef],
  )

  // select one row without a click: the arrow keys and a shift range go on from it
  const selectRow = useCallback(
    (rowId: string) => {
      onSelectedRowsChange?.([rowId])
      anchorRowIdRef.current = rowId
      setActiveRowId(rowId)
    },
    [onSelectedRowsChange],
  )

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      // the arrows move the row the handle has picked up
      if (e.target instanceof Element && e.target.closest('.row-drag-handle')) return
      e.preventDefault()
      if (!rows.length) return

      const direction = e.key === 'ArrowDown' ? 1 : -1
      // With one selectable row the selection is the position: it can move without a click here,
      // from outside the table or because new rows were added above it
      const selectedIndex =
        !multiSelection && selectedRows.length === 1
          ? rows.findIndex((row) => row.id === selectedRows[0])
          : -1
      const activeIndex = selectedIndex >= 0 ? selectedIndex : activeRowIndex
      const currentIndex = activeIndex < 0 ? (direction > 0 ? -1 : rows.length) : activeIndex

      let newIndex = currentIndex
      while (true) {
        newIndex += direction
        if (newIndex < 0 || newIndex >= rows.length) {
          newIndex = Math.max(0, Math.min(rows.length - 1, newIndex))
          break
        }
        if (!isGroupRow(rows[newIndex])) {
          break
        }
      }

      if (newIndex === activeIndex || isGroupRow(rows[newIndex])) return

      const newRowId = rows[newIndex]?.id
      if (!newRowId) return

      if (e.shiftKey && multiSelection) {
        if (selectedRows.includes(newRowId)) {
          // Shrink: deselect the row we're moving away from
          const currentRowId = rows[activeRowIndex]?.id
          if (currentRowId) {
            onSelectedRowsChange?.(selectedRows.filter((id) => id !== currentRowId))
          }
        } else {
          onSelectedRowsChange?.([...selectedRows, newRowId])
        }
      } else {
        onSelectedRowsChange?.([newRowId])
        anchorRowIdRef.current = newRowId
      }

      setActiveRowId(newRowId)
      rowVirtualizer.scrollToIndex(newIndex, { behavior: 'smooth' })
    },
    [activeRowIndex, rows, selectedRows, onSelectedRowsChange, multiSelection, rowVirtualizer],
  )

  return { activeRowIndex, selectRow, handleRowClick, handleKeyDown }
}
