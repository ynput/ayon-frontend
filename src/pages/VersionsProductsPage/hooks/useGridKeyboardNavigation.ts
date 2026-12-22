import { useCallback, useEffect, RefObject, useRef } from 'react'
import { getCellId, parseCellId } from '@shared/containers/ProjectTreeTable/utils/cellUtils'
import {
  getCompareViewerIds,
  getEntitiesViewerIds,
  getEntityViewierIds,
  useProjectTableContext,
} from '@shared/containers'
import { useCanCompareInViewer } from '@shared/hooks'

interface UseGridKeyboardNavigationProps {
  gridData: Array<{ id: string; entityType: string }>
  selectedCells: Set<string>
  setSelectedCells: (cells: Set<string> | ((prev: Set<string>) => Set<string>)) => void
  setFocusedCellId: (cellId: string) => void
  gridContainerRef: RefObject<HTMLDivElement>
  onEnterPress?: (entityId: string) => void
  gridColumnId?: string
  rowSelectionColumnId?: string
  onTabPress?: () => void
}

export const useGridKeyboardNavigation = ({
  gridData,
  selectedCells,
  setSelectedCells,
  setFocusedCellId,
  gridContainerRef,
  onEnterPress,
  gridColumnId = 'name',
  rowSelectionColumnId = 'rowSelection',
  onTabPress,
}: UseGridKeyboardNavigationProps) => {
  const { getEntityById, onOpenPlayer, playerOpen } = useProjectTableContext()
  const canCompare = useCanCompareInViewer()
  // Track the anchor point for shift selections
  const shiftAnchorIndexRef = useRef<number | null>(null)
  // Track the current position (where the user navigated to last)
  const currentPositionRef = useRef<number | null>(null)

  const openPlayerWithId = (id: string) => {
    const entity = getEntityById(id)
    if (entity && onOpenPlayer) {
      const targetIds = getEntityViewierIds(entity)
      onOpenPlayer(targetIds, { quickView: true })
    }
  }

  const calculateColumnsCount = useCallback(() => {
    if (!gridContainerRef.current) return 1

    const container = gridContainerRef.current
    const gridItems = container.querySelectorAll('.grid-item')
    if (gridItems.length < 2) return 1

    // Get the left position of the first two items
    const firstItemLeft = gridItems[0].getBoundingClientRect().left
    const secondItemLeft = gridItems[1].getBoundingClientRect().left

    // If they're on the same row, count how many items fit
    if (Math.abs(firstItemLeft - secondItemLeft) > 10) {
      // Different positions, so they're in different columns
      let columns = 1
      const firstTop = gridItems[0].getBoundingClientRect().top

      for (let i = 1; i < gridItems.length; i++) {
        const itemTop = gridItems[i].getBoundingClientRect().top
        if (Math.abs(itemTop - firstTop) < 10) {
          columns++
        } else {
          break
        }
      }
      return columns
    }

    return 1
  }, [gridContainerRef])

  const getCurrentIndex = useCallback(() => {
    // Find the first selected cell and get its index
    const selectedArray = Array.from(selectedCells)
    if (selectedArray.length === 0) return -1

    // Extract entity ID from the cell ID (format: "cell-entityId-columnId")
    // Try each selected cell until we find a match
    for (const cellId of selectedArray) {
      const entityId = parseCellId(cellId)?.rowId

      const index = gridData.findIndex((item) => item.id === entityId)
      if (index !== -1) return index
    }

    return -1
  }, [selectedCells, gridData])

  const selectItem = useCallback(
    (index: number, shiftKey: boolean, columnId: string = gridColumnId) => {
      if (index < 0 || index >= gridData.length) return

      const entityId = gridData[index].id
      const cellId = getCellId(entityId, columnId)

      // Check if we have any row selections
      const hasRowSelection = Array.from(selectedCells).some((id) =>
        id.includes(rowSelectionColumnId),
      )

      if (shiftKey) {
        // Shift+arrow: extend selection from anchor
        // If no anchor is set, use the current position
        if (shiftAnchorIndexRef.current === null) {
          const current = currentPositionRef.current ?? getCurrentIndex()
          shiftAnchorIndexRef.current = current !== -1 ? current : index
        }

        // Select range from anchor to target
        const start = Math.min(shiftAnchorIndexRef.current, index)
        const end = Math.max(shiftAnchorIndexRef.current, index)
        const newSelection = new Set<string>()

        for (let i = start; i <= end; i++) {
          const id = gridData[i]?.id
          if (id) {
            newSelection.add(getCellId(id, columnId))
            if (hasRowSelection || columnId === rowSelectionColumnId) {
              newSelection.add(getCellId(id, gridColumnId))
              newSelection.add(getCellId(id, rowSelectionColumnId))
            }
          }
        }
        setSelectedCells(newSelection)
        // Update current position but keep anchor
        currentPositionRef.current = index
      } else {
        // Normal arrow: select only this item and reset anchor
        shiftAnchorIndexRef.current = index
        currentPositionRef.current = index
        const newSelection = new Set([cellId])
        if (hasRowSelection || columnId === rowSelectionColumnId) {
          newSelection.add(getCellId(entityId, gridColumnId))
          newSelection.add(getCellId(entityId, rowSelectionColumnId))
        }
        setSelectedCells(newSelection)
      }

      setFocusedCellId(cellId)

      // Update player when arrow key navigation happens while player is open
      if (playerOpen) {
        openPlayerWithId(entityId)
      }

      // a comment being written in the open player keeps the caret
      const keepFocus = !!(document.activeElement as HTMLElement | null)?.closest(
        '#viewer-dialog .comment-container',
      )

      // Focus and scroll the selected card into view
      requestAnimationFrame(() => {
        if (!gridContainerRef.current) return

        // Find the card by data-entity-id attribute
        const card = gridContainerRef.current.querySelector(
          `[data-entity-id="${entityId}"] .entity-card`,
        ) as HTMLElement

        if (card) {
          if (!keepFocus) card.focus()
          card.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        }
      })
    },
    [
      gridData,
      selectedCells,
      setSelectedCells,
      setFocusedCellId,
      getCurrentIndex,
      gridContainerRef,
      gridColumnId,
      rowSelectionColumnId,
      playerOpen,
      onOpenPlayer,
      getEntityById,
    ],
  )

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // Only handle if we're in the grid container
      const container = gridContainerRef.current
      if (!container) return

      // the open player holds focus, so row nav keys no longer come from the grid
      const isRowNavKey = e.key === 'ArrowUp' || e.key === 'ArrowDown'
      const fromOpenPlayer =
        playerOpen &&
        isRowNavKey &&
        !!(document.activeElement as HTMLElement | null)?.closest('#viewer-dialog')

      // Check if the grid container itself is focused or any of its children
      const isGridFocused =
        document.activeElement === container || container.contains(document.activeElement)
      if (!isGridFocused && !fromOpenPlayer) return

      // Use current position if available, otherwise get from selection
      let currentIndex = currentPositionRef.current
      if (currentIndex === null) {
        currentIndex = getCurrentIndex()
        currentPositionRef.current = currentIndex
      }

      if (currentIndex === -1 && !['ArrowDown', 'ArrowRight', 'Home'].includes(e.key)) return

      const columnsCount = calculateColumnsCount()

      // up/down step one item at a time while the player hides the grid layout
      const rowStep = playerOpen ? 1 : columnsCount

      switch (e.key) {
        case 'ArrowUp':
          e.preventDefault()
          if (currentIndex >= rowStep) {
            selectItem(currentIndex - rowStep, e.shiftKey)
          }
          break

        case 'ArrowDown':
          e.preventDefault()
          if (currentIndex === -1) {
            // No selection, select first item
            selectItem(0, false)
          } else if (currentIndex + rowStep < gridData.length) {
            selectItem(currentIndex + rowStep, e.shiftKey)
          }
          break

        case 'ArrowLeft':
          e.preventDefault()
          if (currentIndex > 0) {
            selectItem(currentIndex - 1, e.shiftKey)
          }
          break

        case 'ArrowRight':
          e.preventDefault()
          if (currentIndex === -1) {
            // No selection, select first item
            selectItem(0, false)
          } else if (currentIndex < gridData.length - 1) {
            selectItem(currentIndex + 1, e.shiftKey)
          }
          break

        case 'Enter':
          e.preventDefault()
          if (currentIndex !== -1) {
            // Check if the current item is already selected (both name and rowSelection cells)
            const entityId = gridData[currentIndex].id
            const nameCellId = getCellId(entityId, gridColumnId)
            const rowCellId = getCellId(entityId, rowSelectionColumnId)
            const isFullySelected = selectedCells.has(nameCellId) && selectedCells.has(rowCellId)

            if (isFullySelected && onTabPress) {
              // Already fully selected, move focus to versions table
              onTabPress()
            } else if (onEnterPress) {
              // Not fully selected, execute normal enter behavior
              onEnterPress(entityId)
            }
          }
          break

        case 'Tab':
          // Only handle Tab (not Shift+Tab) if there's a selection and onTabPress is provided
          if (currentIndex !== -1 && onTabPress && !e.shiftKey) {
            e.preventDefault()
            onTabPress()
          }
          break

        case ' ': {
          e.preventDefault()
          // the open player plays and pauses with space; opening it again restarts the video
          if (playerOpen) break

          const entityId = gridData[currentIndex].id
          // several selected items, this one among them: the viewer plays their versions in
          // grid order on a timeline
          const selectedIds = new Set(Array.from(selectedCells, (id) => parseCellId(id)?.rowId))
          const selectedItems = gridData.filter((item) => selectedIds.has(item.id))
          if (onOpenPlayer && selectedItems.length > 1 && selectedIds.has(entityId)) {
            const entities = selectedItems.flatMap((item) => getEntityById(item.id) ?? [])
            const targetIds = getEntitiesViewerIds(entities)
            if (targetIds) onOpenPlayer(targetIds, { quickView: true })
            break
          }
          openPlayerWithId(entityId)

          break
        }

        case 'c': {
          if (!canCompare) break
          // the two selected items' versions, compared in the viewer; Ctrl/Cmd+C copies
          if (playerOpen || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !onOpenPlayer) break
          if ((e.target as HTMLElement).closest('input, textarea, [contenteditable="true"]')) break
          const selectedIds = new Set(Array.from(selectedCells, (id) => parseCellId(id)?.rowId))
          const compareIds = getCompareViewerIds(
            gridData
              .filter((item) => selectedIds.has(item.id))
              .flatMap((item) => getEntityById(item.id) ?? []),
          )
          if (!compareIds) break
          e.preventDefault()
          onOpenPlayer(compareIds)
          break
        }

        case 'Home':
          e.preventDefault()
          selectItem(0, e.shiftKey)
          break

        case 'End':
          e.preventDefault()
          selectItem(gridData.length - 1, e.shiftKey)
          break
      }
    },
    [
      gridData,
      getCurrentIndex,
      selectItem,
      calculateColumnsCount,
      gridContainerRef,
      onEnterPress,
      onTabPress,
      canCompare,
      selectedCells,
      gridColumnId,
      rowSelectionColumnId,
      playerOpen,
      onOpenPlayer,
      getEntityById,
    ],
  )

  useEffect(() => {
    // on document, not the grid container: while the player is open the keys
    // come from the dialog, which is portalled outside the grid
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  // Reset position tracking when selection changes externally (e.g., mouse click)
  const resetPositionTracking = useCallback(() => {
    shiftAnchorIndexRef.current = null
    currentPositionRef.current = null
  }, [])

  return { handleKeyDown, resetPositionTracking }
}
