import { useState, useEffect } from 'react'
import { ColumnDef, ColumnOrderState, RowData } from '@tanstack/react-table'

// A column the order doesn't know (added later, or loaded after the others) goes where it is in
// `columns`: behind the column before it
const withAllColumns = <TData extends RowData>(
  order: ColumnOrderState,
  columns: ColumnDef<TData, any>[],
): ColumnOrderState => {
  const ids = columns.map((c) => c.id as string)
  const result = [...order]
  ids.forEach((id, i) => {
    if (!result.includes(id)) result.splice(i ? result.indexOf(ids[i - 1]) + 1 : 0, 0, id)
  })
  return result
}

export function useTableColumnOrder<TData extends RowData>(
  columns: ColumnDef<TData, any>[],
  columnOrderProp?: ColumnOrderState,
) {
  const [columnOrder, setColumnOrder] = useState<ColumnOrderState>(() =>
    withAllColumns(columnOrderProp ?? [], columns),
  )

  // Sync external column order when it changes (e.g. after view settings load), and new columns.
  // An empty one is the default order, e.g. of a view that was reset.
  useEffect(() => {
    setColumnOrder((current) => {
      const next = withAllColumns(columnOrderProp ?? current, columns)
      return next.length === current.length && next.every((id, i) => id === current[i])
        ? current
        : next
    })
  }, [columnOrderProp, columns])

  return { columnOrder, setColumnOrder }
}
