import type { QueryCondition, QueryFilter } from '@shared/api'
import { filterActivityTypes } from '@shared/api'
import { expandRelativeDates } from '@shared/containers/ProjectTreeTable/utils/expandRelativeDates'
import { searchQueryToFilter } from '@shared/util/searchTerms'
import { REVIEW_SESSION_FILTER_KEY, reviewSessionToBackendCondition } from './reviewSessionFilter'

// UI chip keys handled by getFilterActivityTypes → activityTypes arg.
// Must not leak into the QueryFilter (not in backend whitelist).
const UI_ONLY_KEYS = new Set(Object.keys(filterActivityTypes).filter((k) => k !== 'activity'))

const UI_KEY_TO_BACKEND_KEY: Record<string, string> = {
  has_attachments: 'activity_data.files',
  // not `entity_type`: on inbox rows that column is always 'user'
  origin_type: 'activity_data.origin.type',
}

const isCondition = (c: QueryCondition | QueryFilter): c is QueryCondition => {
  return !!c && 'key' in c
}

const translateCondition = (c: QueryCondition): QueryCondition | QueryFilter | null => {
  const mappedKey = UI_KEY_TO_BACKEND_KEY[c.key] ?? c.key

  if (c.key === 'has_attachments') {
    return c.value ? { key: mappedKey, operator: 'ne', value: [] } : null
  }

  if (c.key === REVIEW_SESSION_FILTER_KEY) return reviewSessionToBackendCondition(c)

  if (c.key === 'category') {
    const values = Array.isArray(c.value) ? (c.value as string[]) : []
    const hasNone = values.includes('__none__')
    const named = values.filter((v) => v !== '__none__')
    const nullCond: QueryFilter = {
      operator: 'or',
      conditions: [
        { key: 'activity_data.category', operator: 'isnull' },
        { key: 'activity_data.category', operator: 'eq', value: '' },
      ],
    }
    const namedCond: QueryCondition = {
      key: 'activity_data.category',
      operator: 'in',
      value: named,
    }
    if (hasNone && named.length) return { operator: 'or', conditions: [nullCond, namedCond] }
    if (hasNone) return nullCond
    if (named.length) return namedCond
    return null
  }

  if (c.key === 'body' && c.operator === 'like' && typeof c.value === 'string') {
    return searchQueryToFilter(c.value, (term) => ({ ...c, key: mappedKey, value: `%${term}%` }))
  }

  // "Author" UI filter matches actor OR assignee, so picking a user surfaces
  // both their comments/versions AND assignment events involving them.
  if (c.key === 'author') {
    return {
      operator: 'or',
      conditions: [
        { ...c, key: 'activity_data.author' },
        { ...c, key: 'activity_data.assignee' },
      ],
    }
  }

  return { ...c, key: mappedKey }
}

const translate = (node: QueryCondition | QueryFilter): QueryCondition | QueryFilter | null => {
  if (isCondition(node)) {
    if (UI_ONLY_KEYS.has(node.key)) return null
    return translateCondition(node)
  }

  const translated = (node.conditions || [])
    .map((c) => translate(c))
    .filter((c): c is QueryCondition | QueryFilter => c !== null)

  if (translated.length === 0) return null

  return { operator: node.operator || 'and', conditions: translated }
}

export const buildBackendFilterObject = (filter: QueryFilter | undefined): QueryFilter | null => {
  if (!filter || !filter.conditions?.length) return null

  const expanded = expandRelativeDates(filter as any) as QueryFilter
  const translated = translate(expanded)
  if (!translated) return null

  return translated as QueryFilter
}

export const buildBackendFilter = (filter: QueryFilter | undefined): string | undefined => {
  const translated = buildBackendFilterObject(filter)
  if (!translated) return undefined

  return JSON.stringify(translated)
}

export default buildBackendFilter
