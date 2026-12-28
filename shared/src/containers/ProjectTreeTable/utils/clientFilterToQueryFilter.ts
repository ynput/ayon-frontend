import { getFilterFromId } from '@ynput/ayon-react-components'
import type { QueryCondition, QueryFilter } from '../types/operations'
import { detectRelativeDatePattern } from '@shared/components/SearchFilter/filterDates'
import { createRelativeValue } from './expandRelativeDates'
const NO_DATE = 'no-date'

// New type that cherry picks only the needed fields from Filter
export type FilterForQuery = {
  id: string
  values?: { id: string; values?: { id: string }[]; isCustom?: boolean }[]
  type?: string
  singleSelect?: boolean
  inverted?: boolean
  operator?: string
}

/**
 * Converts a datetime Filter to a nested QueryFilter with gte/lte conditions.
 * Returns null if no date conditions could be created.
 * Shared with other filter adapters (e.g. subtasksFilterAdapter).
 */
export const convertDateFilterToQueryFilter = (
  key: string,
  filter: { values?: FilterForQuery['values']; inverted?: boolean },
): QueryFilter | null => {
  if (!filter.values || filter.values.length === 0) return null

  const dateConditions: QueryCondition[] = filter.values.flatMap((filterValue) => {
    const conditions: QueryCondition[] = []
    const dateValues = filterValue.values

    const startISO = dateValues?.[0]?.id
    const endISO = dateValues?.[1]?.id
    const relativePattern =
      startISO && endISO && startISO !== NO_DATE && endISO !== NO_DATE
        ? detectRelativeDatePattern(startISO, endISO)
        : null

    if (dateValues?.[0] !== undefined && dateValues?.[0].id !== NO_DATE) {
      conditions.push({
        key,
        operator: filter.inverted ? 'lte' : 'gte',
        value: relativePattern ? createRelativeValue(relativePattern.id, 0) : dateValues[0].id,
      })
    }

    if (dateValues?.[1] !== undefined && dateValues?.[1].id !== NO_DATE) {
      conditions.push({
        key,
        operator: filter.inverted ? 'gte' : 'lte',
        value: relativePattern ? createRelativeValue(relativePattern.id, 1) : dateValues[1].id,
      })
    }

    return conditions
  })

  if (dateConditions.length === 0) return null

  return {
    conditions: dateConditions,
    operator: filter.inverted ? 'or' : 'and',
  } as QueryFilter
}

export const clientFilterToQueryFilter = (filters: FilterForQuery[]): QueryFilter => {
  // If there are no filters, return an empty filter
  if (!filters || filters.length === 0) {
    return {}
  }

  // Process each filter as its own condition
  const conditions: (QueryCondition | QueryFilter)[] = filters
    .filter((f) => !!f.values?.length)
    .filter((f) => f.id !== 'hierarchy') // remove hierarchy filter as it is handled separately
    .flatMap((filter) => convertFilterToCondition(filter))

  // Return the QueryFilter with all conditions combined with AND
  return {
    conditions,
    operator: 'and',
  }
}

// Cleared text attribs are stored as "" (not null), so nullness checks on text
// fields must cover both states. queryFilterToClientFilter reverses these shapes.
const textEmptyGroup = (key: string): QueryFilter => ({
  conditions: [
    { key, operator: 'isnull' },
    { key, operator: 'eq', value: '' },
  ],
  operator: 'or',
})

const textNotEmptyGroup = (key: string): QueryFilter => ({
  conditions: [
    { key, operator: 'notnull' },
    { key, operator: 'ne', value: '' },
  ],
  operator: 'and',
})

// Helper function to convert a single Filter to a QueryCondition
const convertFilterToCondition = (filter: FilterForQuery): QueryCondition | QueryFilter => {
  // Extract key from filter ID (split by underscore if needed)
  const key = getFilterFromId(filter.id)

  // Handle values based on filter type
  let value: QueryCondition['value']

  // there is any value
  const hasSomeValue =
    Array.isArray(filter.values) && filter.values.map((v) => v.id)?.includes('hasValue')
  const hasNoValue =
    Array.isArray(filter.values) && filter.values.map((v) => v.id)?.includes('noValue')

  if (filter.values && filter.values.length > 0) {
    if (filter.singleSelect) {
      // @ts-expect-error
      value = convertValueByType(filter.values[0].id, filter.type)
    } else {
      // @ts-expect-error
      value = filter.values.map((v) => convertValueByType(v.id, filter.type))
    }
  }

  // Determine if this is likely a list field based on filter type
  // (an attribute can have any name, only its type counts)
  const isListField =
    filter.type?.startsWith('list_of_') ||
    (!key.startsWith('attrib.') && (key.includes('tags') || key.includes('assignees')))
  const isDateField = filter.type === 'datetime'
  const isBooleanField = filter.type === 'boolean'
  // Version field is a special numeric field that should use exact matching
  const isNumberField =
    key.endsWith('version') || filter.type === 'integer' || filter.type === 'float'

  // Check if any of the values are custom (user-entered values)
  const hasCustomValues = filter.values && filter.values.some((v) => v.isCustom === true)

  // Determine the appropriate operator based on filter properties and type
  let operator: QueryCondition['operator'] = 'eq'

  // Handling NULL values
  if (value === undefined) {
    operator = filter.inverted ? 'notnull' : 'isnull'
    return { key, operator }
  }

  const isTextField = filter.type === 'string' && !isListField

  // Handle different filter types
  if (hasSomeValue) {
    if (isTextField) {
      return filter.inverted ? textEmptyGroup(key) : textNotEmptyGroup(key)
    }
    // we set the value to the empty state and then say it should not be that
    value = isListField ? [] : undefined
    operator = isListField
      ? filter.inverted
        ? 'eq'
        : 'ne'
      : filter.inverted
      ? 'isnull'
      : 'notnull'
  } else if (hasNoValue) {
    if (isTextField) {
      return filter.inverted ? textNotEmptyGroup(key) : textEmptyGroup(key)
    }
    // we set the value to the empty state and then say it should be that
    value = isListField ? [] : undefined
    operator = isListField
      ? filter.inverted
        ? 'ne'
        : 'eq'
      : filter.inverted
      ? 'notnull'
      : 'isnull'
  } else if (isListField) {
    if (filter.inverted) {
      operator = filter.operator === 'AND' ? 'excludesall' : 'excludesany'
    } else {
      operator = filter.operator === 'AND' ? 'includesall' : 'includesany'
    }
  } else if (isDateField) {
    const dateQueryFilter = convertDateFilterToQueryFilter(key, filter)
    if (dateQueryFilter) return dateQueryFilter
    // If no date conditions were created, fall back to a basic equality check
    operator = filter.inverted ? 'ne' : 'eq'
  } else if (isBooleanField) {
    operator = filter.inverted ? 'ne' : 'eq'
  } else if (hasCustomValues && !isListField && !isNumberField) {
    // Handle custom values with partial matching using LIKE operator
    // If we have custom values, we need to use LIKE operator with wildcards for partial matching
    // Note: Version fields and numeric fields use exact matching (eq/in) instead
    // Excluded custom values use NOT LIKE; they are AND-ed so none of them may match
    const likeOperator: QueryCondition['operator'] = filter.inverted ? 'notlike' : 'like'

    if (!filter.values || filter.values.length === 0) {
      // This shouldn't happen but handle it gracefully
      operator = filter.inverted ? 'notin' : 'in'
    } else {
      // Separate custom and non-custom values
      const customValues = filter.values.filter((v) => v.isCustom === true)
      const nonCustomValues = filter.values.filter((v) => !v.isCustom)

      // If we only have custom values
      if (nonCustomValues.length === 0) {
        if (customValues.length === 1) {
          // Single custom value - use simple LIKE operator
          operator = likeOperator
          value = `%${customValues[0].id}%`
        } else {
          // Multiple custom values - create OR conditions for each
          const conditions: QueryCondition[] = customValues.map((v) => ({
            key,
            operator: likeOperator,
            value: `%${v.id}%`,
          }))

          return {
            conditions,
            operator: filter.inverted ? 'and' : 'or',
          } as QueryFilter
        }
      } else {
        // We have both custom and non-custom values
        // Create separate conditions for each type
        const conditions: QueryCondition[] = []

        // Add non-custom values condition
        if (nonCustomValues.length > 0) {
          conditions.push({
            key,
            operator: filter.inverted ? 'notin' : 'in',
            value: nonCustomValues.map((v) =>
              convertValueByType(v.id, filter.type),
            ) as QueryCondition['value'],
          })
        }

        // Add custom values conditions (each needs its own LIKE)
        customValues.forEach((v) => {
          conditions.push({
            key,
            operator: likeOperator,
            value: `%${v.id}%`,
          })
        })

        return {
          conditions,
          operator: filter.inverted ? 'and' : 'or',
        } as QueryFilter
      }
    }
  } else {
    // DEFAULT for other scalar fields
    operator = filter.inverted ? 'notin' : 'in'
  }

  return { key, value, operator }
}

// Helper function to convert values based on the filter type
const convertValueByType = (value: string, type?: string): string | number | boolean => {
  if (!type) return value

  switch (type) {
    case 'integer':
    case 'list_of_integers':
      return parseInt(value, 10)
    case 'float':
      return parseFloat(value)
    case 'boolean':
      return value.toLowerCase() === 'true'
    default:
      return value
  }
}

export default clientFilterToQueryFilter
