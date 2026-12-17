import type { QueryCondition } from '@shared/api'

export const REVIEW_SESSION_FILTER_KEY = 'in_review_session'

// The filter's values. "This review session" is the id of the open one, so the filter means the
// same wherever it is passed on (e.g. to an addon's export).
export const ANY_REVIEW_SESSION = 'any'
export const NO_REVIEW_SESSION = 'none'

export const reviewSessionToBackendCondition = (c: QueryCondition): QueryCondition | null => {
  const value = Array.isArray(c.value) ? (c.value[0] as string | undefined) : undefined
  const key = 'activity_data.entityList'
  if (!value) return null
  if (value === ANY_REVIEW_SESSION) return { key, operator: 'notnull' }
  if (value === NO_REVIEW_SESSION) return { key, operator: 'isnull' }
  return { key, operator: 'eq', value }
}
