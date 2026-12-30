import { useCallback, useRef, useState } from 'react'
import {
  ColumnOrderState,
  ColumnSizingState,
  SortingState,
  VisibilityState,
} from '@tanstack/react-table'
import { readLocalStorage, writeLocalStorage } from '@shared/hooks/useLocalStorage'

export type RecordsTableState = {
  sizing?: ColumnSizingState
  order?: ColumnOrderState
  sorting?: SortingState
  // only the hidden columns, as false
  visibility?: VisibilityState
}

/** The user's column widths, order, visibility and sort: kept in localStorage under the key, if there is one */
export const useRecordsTableState = (stateKey?: string) => {
  const [state, setLocalState] = useState<RecordsTableState>(() =>
    stateKey ? readLocalStorage(stateKey, {}) : {},
  )
  const stateRef = useRef(state)

  const setState = useCallback(
    (change: RecordsTableState) => {
      stateRef.current = { ...stateRef.current, ...change }
      setLocalState(stateRef.current)
      if (stateKey) writeLocalStorage(stateKey, stateRef.current)
    },
    [stateKey],
  )

  return [state, setState] as const
}
