import { useViewsState } from '@shared/containers/Views'
import type { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'

// an empty filter, not nothing: that would leave the saved one
const NO_FILTER: QueryFilter = { conditions: [] }

/** A list's filter, saved with the view under `key` */
export const useViewFilter = <Key extends string>(key: Key) => {
  const [filter, setFilter] = useViewsState<Record<string, QueryFilter | undefined>>(key)
  const onFilterChange = (newFilter: QueryFilter | undefined) => setFilter(newFilter ?? NO_FILTER)

  return [filter as QueryFilter | undefined, onFilterChange] as const
}
