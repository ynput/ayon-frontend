import type { RowSelectionState } from '@tanstack/react-table'
import type { SimpleTableRow } from '@shared/containers/SimpleTable/SimpleTable.types'

// drops rows counted 0; rows without a count and selected rows stay
export const filterEmptySliceRows = (
  rows: SimpleTableRow[],
  selection: RowSelectionState,
): SimpleTableRow[] =>
  rows.flatMap((row) => {
    const subRows = row.subRows?.length ? filterEmptySliceRows(row.subRows, selection) : row.subRows
    const isEmpty = row.badge === '0' && !selection[row.id] && !subRows?.length
    return isEmpty ? [] : [{ ...row, subRows }]
  })
