import type { TableCellContextData } from '../hooks/useCellContextMenu'

/**
 * The cells of the entities a cell menu item acts on, like the built-in items: the selected cells
 * (not row checkboxes), else the selected rows, else the clicked cell. Without group rows and
 * restricted entities.
 */
export const getMenuCells = (
  cell: TableCellContextData,
  selectedCells: TableCellContextData[],
  meta: { selectedCells: string[] },
): TableCellContextData[] => {
  const selectedCellIds = new Set(meta.selectedCells)
  const cells = selectedCells.filter((selected) => selectedCellIds.has(selected.cellId))
  const source = cells.length ? cells : selectedCells.length ? selectedCells : [cell]
  return source.filter(
    ({ isGroup, entityId, entityType }) =>
      !isGroup && entityId && entityType && entityType !== 'unknown',
  )
}
