import { useCallback, useEffect } from 'react'
import { isFromOtherTable } from '../utils/tableOwnership'
import { useSelectionCellsContext } from '../context/selection-cells'
import { useCellEditing } from '../context/cell-editing' // keep for editingCellId/setEditingCellId
import { parseCellId, getCellId } from '../utils/cellUtils'
import { useProjectTableContext } from '../context/project-table'
import { useProjectDataContext } from '../context/project-data'
import { useDetailsPanelEntityContext } from '../context/details-panel-entity'
import { getCompareViewerIds, getEntitiesViewerIds, getEntityViewierIds } from '../utils'
import type { EntityMap } from '../types/table'
import { isEntityRestricted, READ_ONLY } from '../utils/restrictedEntity'
import { useGetBundleAddon } from '@shared/hooks'
import { useTaskColumnsContext } from '../taskColumns/TaskColumnsContextInstance'
import { isTaskColumnId } from '../taskColumns/taskColumnsHelpers'

export default function useKeyboardNavigation() {
  const { attribFields, getEntityById, onOpenPlayer, playerOpen, isRowReadOnly, tableId } =
    useProjectTableContext()
  const { canWriteLabelPermission, canWriteNamePermission } = useProjectDataContext()
  const canOpenRenameDialog = canWriteLabelPermission || canWriteNamePermission

  const {
    focusedCellId,
    selectedCells,
    gridMap,
    selectCell,
    focusCell,
    clearSelection,
    setFocusedCellId,
  } = useSelectionCellsContext()

  const { setEditingCellId, editingCellId } = useCellEditing()
  const { setSelectedEntity } = useDetailsPanelEntityContext()
  const taskColumns = useTaskColumnsContext()

  const focusCellElement = useCallback(
    (cellId: string) => {
      focusCell(cellId)
      console.log(cellId)
      requestAnimationFrame(() => document.getElementById(cellId)?.closest('td')?.focus())
    },
    [focusCell],
  )

  const { getBundleAddonVersion } = useGetBundleAddon()
  const hasReviewAddon = !!getBundleAddonVersion('review', { minVersion: '1.0.18' })

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (isFromOtherTable(e, tableId)) return
      const target = e.target as HTMLElement
      // the open player holds focus, so row nav keys no longer come from a cell
      const isRowNavKey = e.key === 'ArrowUp' || e.key === 'ArrowDown'
      const fromOpenPlayer = playerOpen && isRowNavKey && !!target?.closest('#viewer-dialog')
      if (!fromOpenPlayer && !target?.closest('tbody td')) {
        return
      }

      // the comment input only lets row nav keys through while it is empty; the caret stays in it
      const fromEmptyComment = fromOpenPlayer && !!target.closest('.comment-container')

      // Skip if event target is an input element or contentEditable
      if (
        !fromEmptyComment &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.getAttribute('role') === 'textbox' ||
          target.tagName === 'LI')
      ) {
        return
      }

      // allow keyboard and up and down only if the player is open
      if (playerOpen && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return

      // Don't handle keyboard events if we are currently editing a cell
      if (editingCellId) return

      // Don't handle keyboard events if we don't have a focused cell
      if (!focusedCellId) return

      const position = parseCellId(focusedCellId)
      if (!position) return

      const { rowId, colId } = position
      const rowIndex = gridMap.rowIdToIndex.get(rowId)
      const colIndex = gridMap.colIdToIndex.get(colId)

      if (rowIndex === undefined || colIndex === undefined) return

      const isReadOnly =
        (colId.startsWith('attrib_') &&
          attribFields.find((a) => a.name === colId.replace('attrib_', ''))?.readOnly) ||
        target.closest('td')?.querySelector(`.${READ_ONLY}`) !== null

      const openPlayer = (entityId: string) => {
        // try to open the player if onOpenPlayer is defined
        if (onOpenPlayer) {
          const entity = getEntityById(entityId)
          // on a folder row a task column plays its cell's task, not the folder
          if (entity?.entityType === 'folder' && isTaskColumnId(colId)) {
            const task = taskColumns?.getCellTask(entityId, colId)
            if (task) onOpenPlayer({ taskId: task.id }, { quickView: true })
            return
          }
          if (entity) {
            const targetIds = getEntityViewierIds(entity)
            onOpenPlayer(targetIds, { quickView: true })
          }
        }
      }

      // The selected rows' entities in table order. From a task column, the tasks of the selected
      // task cells instead of their folder rows, like openPlayer.
      const getSelectedEntities = () => {
        const entities = new Map<string, EntityMap>()
        const cells = [...selectedCells]
          .flatMap((cellId) => parseCellId(cellId) ?? [])
          .filter((cell) => gridMap.rowIdToIndex.has(cell.rowId))
          .sort(
            (a, b) =>
              gridMap.rowIdToIndex.get(a.rowId)! - gridMap.rowIdToIndex.get(b.rowId)! ||
              (gridMap.colIdToIndex.get(a.colId) ?? 0) - (gridMap.colIdToIndex.get(b.colId) ?? 0),
          )
        for (const cell of cells) {
          let entity = getEntityById(cell.rowId)
          if (entity?.entityType === 'folder' && isTaskColumnId(colId)) {
            entity = taskColumns?.getCellTask(cell.rowId, cell.colId)
          }
          if (entity) entities.set(entity.id, entity)
        }
        return [...entities.values()]
      }

      // Handle different keys
      switch (e.key) {
        case 'ArrowUp': {
          e.preventDefault()
          if (rowIndex > 0) {
            const newRowId = gridMap.indexToRowId.get(rowIndex - 1)
            if (newRowId) {
              const newCellId = getCellId(newRowId, colId)
              selectCell(newCellId, e.shiftKey, e.shiftKey)
              if (fromEmptyComment) focusCell(newCellId)
              else focusCellElement(newCellId)

              // if the player is open, update with new selected cell
              if (playerOpen) {
                openPlayer(newRowId)
              }
            }
          }
          break
        }
        case 'ArrowDown': {
          e.preventDefault()
          const newRowId = gridMap.indexToRowId.get(rowIndex + 1)
          if (newRowId) {
            const newCellId = getCellId(newRowId, colId)
            selectCell(newCellId, e.shiftKey, e.shiftKey)
            if (fromEmptyComment) focusCell(newCellId)
            else focusCellElement(newCellId)

            // if the player is open, update with new selected cell
            if (playerOpen) {
              openPlayer(newRowId)
            }
          }
          break
        }
        case 'ArrowLeft': {
          e.preventDefault()
          if (colIndex > 0) {
            const newColId = gridMap.indexToColId.get(colIndex - 1)
            if (newColId) {
              const newCellId = getCellId(rowId, newColId)
              selectCell(newCellId, e.shiftKey, e.shiftKey)
              focusCellElement(newCellId)
            }
          }
          break
        }
        case 'ArrowRight': {
          e.preventDefault()
          const newColId = gridMap.indexToColId.get(colIndex + 1)
          if (newColId) {
            const newCellId = getCellId(rowId, newColId)
            selectCell(newCellId, e.shiftKey, e.shiftKey)
            focusCellElement(newCellId)
          }
          break
        }
        case 'Enter': {
          e.preventDefault()
          // Only open details panel for name column on folders/tasks
          if (colId === 'name') {
            const entity = getEntityById(rowId)
            // Check if entity is restricted - prevent opening details panel
            const isRestricted = entity && isEntityRestricted(entity.entityType)
            if (
              entity &&
              (entity.entityType === 'folder' || entity.entityType === 'task') &&
              !isRestricted
            ) {
              setSelectedEntity({
                entityId: rowId,
                entityType: entity.entityType,
              })
            }
          } else {
            // For all other columns, start editing the cell (if not read-only)
            if (!isReadOnly) {
              const checkbox = colId.startsWith('attrib_')
                ? document
                    .getElementById(focusedCellId)
                    ?.querySelector<HTMLInputElement>('input[type="checkbox"]')
                : null
              if (checkbox && !checkbox.disabled) {
                checkbox.click()
              } else {
                setEditingCellId(focusedCellId)
              }
            }
          }
          break
        }
        case 'Escape': {
          e.preventDefault()
          // Clear selection and stop editing
          clearSelection()
          setEditingCellId(null)
          setFocusedCellId(null)
          break
        }
        case 'Tab': {
          e.preventDefault()
          // Move to next cell (right if no shift, left if shift)
          const nextColIndex = e.shiftKey ? colIndex - 1 : colIndex + 1
          const nextColId = gridMap.indexToColId.get(nextColIndex)

          if (nextColId) {
            // Move to next/prev column in same row
            const newCellId = getCellId(rowId, nextColId)
            selectCell(newCellId, false, false)
            focusCellElement(newCellId)
          } else if (!e.shiftKey && rowIndex < gridMap.rowIdToIndex.size - 1) {
            // Move to first column of next row
            const newRowId = gridMap.indexToRowId.get(rowIndex + 1)
            const firstColId = gridMap.indexToColId.get(0)
            if (newRowId && firstColId) {
              const newCellId = getCellId(newRowId, firstColId)
              selectCell(newCellId, false, false)
              focusCellElement(newCellId)
            }
          } else if (e.shiftKey && rowIndex > 0) {
            // Move to last column of previous row
            const newRowId = gridMap.indexToRowId.get(rowIndex - 1)
            const lastColId = gridMap.indexToColId.get(gridMap.colIdToIndex.size - 1)
            if (newRowId && lastColId) {
              const newCellId = getCellId(newRowId, lastColId)
              selectCell(newCellId, false, false)
              focusCellElement(newCellId)
            }
          }
          break
        }
        case ' ': {
          e.preventDefault()
          // several selected rows, this one among them: the viewer plays their versions in
          // table order on a timeline
          const isSelected = [...selectedCells].some((id) => parseCellId(id)?.rowId === rowId)
          const entities = isSelected ? getSelectedEntities() : []
          if (onOpenPlayer && entities.length > 1) {
            const targetIds = getEntitiesViewerIds(entities)
            if (targetIds) onOpenPlayer(targetIds, { quickView: true })
            break
          }
          // attempt to open the player
          openPlayer(rowId)
          break
        }
        case 'c': {
          if (!hasReviewAddon) return
          // the two selected rows' versions, compared in the viewer; Ctrl/Cmd+C copies
          if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !onOpenPlayer) return

          const compareIds = getCompareViewerIds(getSelectedEntities())
          if (!compareIds) return
          e.preventDefault()
          onOpenPlayer(compareIds)
          break
        }
        case 'r': {
          // Don't prevent default if Ctrl/Cmd is held (allow page reload)
          if (e.ctrlKey || e.metaKey) {
            return
          }
          e.preventDefault()
          // Check if focused cell is name column on folder/task and user has rename permissions
          if (colId === 'name' && canOpenRenameDialog && !isRowReadOnly(rowId)) {
            const entity = getEntityById(rowId)
            if (entity && (entity.entityType === 'folder' || entity.entityType === 'task')) {
              const nameCellId = getCellId(rowId, 'name')
              setEditingCellId(nameCellId)
            }
          }
          break
        }
      }
    },
    [
      focusedCellId,
      selectedCells,
      gridMap,
      selectCell,
      focusCell,
      focusCellElement,
      clearSelection,
      setEditingCellId,
      editingCellId,
      getEntityById,
      onOpenPlayer,
      playerOpen,
      setSelectedEntity,
      canOpenRenameDialog,
      tableId,
      hasReviewAddon,
      taskColumns,
    ],
  )

  // Attach the keydown event handler to the document
  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown)

    // Cleanup the event listener on component unmount
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [
    handleKeyDown,
    focusedCellId,
    gridMap,
    selectCell,
    focusCellElement,
    clearSelection,
    setEditingCellId,
    editingCellId,
    playerOpen,
    setSelectedEntity,
  ])
  return {
    handleKeyDown,
    focusedCellId,
    gridMap,
    selectCell,
    focusCell,
    clearSelection,
    setEditingCellId,
    editingCellId,
  }
}
