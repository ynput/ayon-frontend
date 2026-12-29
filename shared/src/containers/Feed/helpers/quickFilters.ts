import type { QueryCondition, QueryFilter } from '@shared/api'

/** the filters with a button in the feed's header */
export type QuickFilterKey = 'comments' | 'checklists'

const isQuickFilter = (condition: QueryCondition | QueryFilter, key: QuickFilterKey) =>
  'key' in condition && condition.key === key

export const hasQuickFilter = (filter: QueryFilter, key: QuickFilterKey): boolean =>
  !!filter.conditions?.some((c) => isQuickFilter(c, key) && 'value' in c && c.value === true)

/** The filter with this one switched on or off, and its other conditions kept. */
export const toggleQuickFilter = (filter: QueryFilter, key: QuickFilterKey): QueryFilter => {
  const others = (filter.conditions ?? []).filter((c) => !isQuickFilter(c, key))
  return {
    ...filter,
    conditions: hasQuickFilter(filter, key)
      ? others
      : [...others, { key, operator: 'eq', value: true }],
  }
}
