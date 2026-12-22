import { createContext } from 'react'
import type { useSortable } from '@dnd-kit/sortable'

export type RowDrag = Pick<
  ReturnType<typeof useSortable>,
  'attributes' | 'listeners' | 'setActivatorNodeRef'
>

/** What the handle inside a row needs to drag that row. Null when the rows can't be reordered. */
export const RowDragContext = createContext<RowDrag | null>(null)
