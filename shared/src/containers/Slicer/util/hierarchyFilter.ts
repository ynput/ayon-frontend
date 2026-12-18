import type { QueryCondition as FormCondition } from '@shared/api'
import type {
  QueryCondition,
  QueryFilter,
} from '@shared/containers/ProjectTreeTable/types/operations'
import { evaluateCondition } from '@shared/components/SimpleForm/ruleEngine'
import type { SimpleTableRow } from '@shared/containers/SimpleTable/SimpleTable.types'

type FolderValues = Record<string, unknown>

const isQueryFilter = (node: QueryCondition | QueryFilter): node is QueryFilter =>
  'conditions' in node

const isEmptyValue = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0)

// A hierarchy row's folder, keyed like the conditions of the folder filter (attrib.<name> for the
// attributes, inherited values included)
export const getFolderFilterValues = (row: SimpleTableRow): FolderValues => {
  const data = (row.data ?? {}) as Record<string, unknown>
  const attrib = (data.attrib ?? {}) as Record<string, unknown>
  const values: FolderValues = {
    name: data.name,
    status: data.status,
    tags: data.tags ?? [],
    folderType: data.subType,
  }
  for (const [name, value] of Object.entries(attrib)) values[`attrib.${name}`] = value
  return values
}

const matchesCondition = (condition: QueryCondition, values: FolderValues): boolean => {
  const { key, operator = 'eq', value } = condition
  const fieldValue = values[key]

  // "Has value" and "No value" of list fields compare with an empty list
  if ((operator === 'eq' || operator === 'ne') && (value === undefined || Array.isArray(value))) {
    if (!Array.isArray(value) || value.length === 0) {
      return isEmptyValue(fieldValue) === (operator === 'eq')
    }
  }

  // an unset boolean is No, as on the server
  if (typeof value === 'boolean') {
    return evaluateCondition(condition as FormCondition, { [key]: fieldValue === true })
  }

  return evaluateCondition(condition as FormCondition, values)
}

export const matchesFolderFilter = (filter: QueryFilter, values: FolderValues): boolean => {
  const conditions = filter.conditions ?? []
  if (!conditions.length) return true

  const results = conditions.map((node) =>
    isQueryFilter(node) ? matchesFolderFilter(node, values) : matchesCondition(node, values),
  )
  return (filter.operator ?? 'and') === 'and' ? results.every(Boolean) : results.some(Boolean)
}

export const hasFolderFilter = (filter?: QueryFilter): filter is QueryFilter =>
  !!filter?.conditions?.length

// The tree keeps the matching folders and the folders above them, like its search
export const filterHierarchyRows = (
  rows: SimpleTableRow[],
  filter: QueryFilter,
): SimpleTableRow[] =>
  rows.flatMap((row) => {
    const subRows = row.subRows?.length ? filterHierarchyRows(row.subRows, filter) : []
    const keep = subRows.length > 0 || matchesFolderFilter(filter, getFolderFilterValues(row))
    return keep ? [{ ...row, subRows }] : []
  })
