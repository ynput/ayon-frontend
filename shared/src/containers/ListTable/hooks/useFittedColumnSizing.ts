import { RefObject, useLayoutEffect, useMemo, useState } from 'react'
import { ColumnDef, ColumnSizingState, RowData } from '@tanstack/react-table'

const DEFAULT_SIZE = 150
// how much of its width a column without a minSize keeps
const DEFAULT_MIN_SHARE = 0.75

/**
 * Column widths that fit in the table: when the columns are a little wider than the table, each
 * gives up a share of its width, down to its `minSize`. Undefined when they fit as they are, or
 * when they would get too narrow: then the table scrolls sideways.
 */
export const useFittedColumnSizing = <TData extends RowData>(
  containerRef: RefObject<HTMLElement>,
  columns: ColumnDef<TData, any>[],
  enabled: boolean,
): ColumnSizingState | undefined => {
  const [width, setWidth] = useState<number>()

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!enabled || !container) return
    // without the scrollbar
    const update = () => setWidth(container.clientWidth)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(container)
    return () => observer.disconnect()
  }, [containerRef, enabled])

  return useMemo(() => {
    if (!enabled || !width) return undefined

    const sizes = columns.map(({ id, size = DEFAULT_SIZE, minSize, enableResizing }) => ({
      id: id as string,
      size,
      spare:
        enableResizing === false ? 0 : Math.max(0, size - (minSize ?? size * DEFAULT_MIN_SHARE)),
    }))
    const excess = sizes.reduce((sum, { size }) => sum + size, 0) - width
    const spare = sizes.reduce((sum, column) => sum + column.spare, 0)
    if (excess <= 0 || excess > spare) return undefined

    return Object.fromEntries(
      sizes.map((c) => [c.id, Math.floor(c.size - (c.spare * excess) / spare)]),
    )
  }, [columns, enabled, width])
}
