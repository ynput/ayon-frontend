import { Filter, getFilterFromId, Option, SEARCH_FILTER_ID } from '@ynput/ayon-react-components'
import { startCase } from 'lodash'
import { filterBySearchQuery, getAttributeIcon, hasEnumOptions } from '@shared/util'
import {
  ATTRIBUTE_SCOPE_OPTIONS,
  type AttributeForm,
  type AttributeScopeOption,
} from './AttributeEditorForm'
import { getUiTypeLabel } from './attributeTypeMap'

/** the filters an attribute list can have, next to the free text search */
export type AttributeFilterField = 'scope' | 'type' | 'origin' | 'inherit'

/** how the filters read a row. Keep it outside the component: the options are built from it. */
export interface AttributeFilterSource<T> {
  getAttribute: (row: T) => AttributeForm
  /** the type as the app's table shows it, when it has its own names */
  getTypeLabel?: (row: T) => string
  /** text the search also finds the row by, next to its title, name, description, type and scopes */
  getSearchText?: (row: T) => string
}

const typeLabelOf = <T>(row: T, { getAttribute, getTypeLabel }: AttributeFilterSource<T>) => {
  if (getTypeLabel) return getTypeLabel(row)
  // an enum is a "Select", not a "Text"
  const { type, enum: values, enumResolver } = getAttribute(row).data
  return getUiTypeLabel(type, values, enumResolver)
}

const scopesOf = (attribute: AttributeForm): string[] => attribute.scope ?? []

/** the values a row has for a filter, as the ids of that filter's options */
const getFilterValues = <T>(
  field: string,
  row: T,
  source: AttributeFilterSource<T>,
): string[] | null => {
  const attribute = source.getAttribute(row)
  switch (field as AttributeFilterField) {
    case 'scope':
      return scopesOf(attribute)
    case 'type':
      return [typeLabelOf(row, source)]
    case 'origin':
      return [attribute.builtin ? 'builtin' : 'custom']
    case 'inherit':
      return [String(!!attribute.data.inherit)]
    default:
      return null
  }
}

export const getAttributeFilterOptions = <T>(
  data: T[],
  source: AttributeFilterSource<T>,
  fields: AttributeFilterField[],
  scopeOptions: AttributeScopeOption[] = ATTRIBUTE_SCOPE_OPTIONS,
): Option[] => {
  const typeIcons = new Map(
    data.map((row) => {
      const attribute = source.getAttribute(row)
      const icon = getAttributeIcon('', attribute.data.type, hasEnumOptions(attribute.data))
      return [typeLabelOf(row, source), icon] as const
    }),
  )
  // built-in attributes can have scopes the editor does not offer (workfile)
  const scopeLabels = new Map<string, string>([
    ...data
      .flatMap((row) => scopesOf(source.getAttribute(row)))
      .map((s) => [s, startCase(s)] as const),
    ...scopeOptions.map(({ value, label }) => [value, label] as const),
  ])

  const options: Record<AttributeFilterField, Option> = {
    scope: {
      id: 'scope',
      label: 'Scope',
      icon: 'category',
      type: 'list_of_strings',
      operator: 'OR',
      operatorChangeable: true,
      values: [...scopeLabels].map(([id, label]) => ({ id, label })),
    },
    type: {
      id: 'type',
      label: 'Type',
      icon: 'text_fields',
      type: 'string',
      operator: 'OR',
      values: [...typeIcons]
        .map(([label, icon]) => ({ id: label, label, icon }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    },
    origin: {
      id: 'origin',
      label: 'Origin',
      icon: 'deployed_code',
      type: 'string',
      singleSelect: true,
      values: [
        { id: 'custom', label: 'Custom' },
        { id: 'builtin', label: 'Built-in' },
      ],
    },
    inherit: {
      id: 'inherit',
      label: 'Inherit',
      icon: 'account_tree',
      type: 'boolean',
      singleSelect: true,
      values: [
        { id: 'true', label: 'Inherited', icon: 'check_box' },
        { id: 'false', label: 'Not inherited', icon: 'check_box_outline_blank' },
      ],
    },
  }
  return fields.map((field) => options[field])
}

/** The rows that pass every filter of an `AttributesFilter`, in their own order. */
export const filterAttributes = <T>(
  data: T[],
  filters: Filter[],
  source: AttributeFilterSource<T>,
): T[] => {
  const getHaystack = (row: T) => {
    const attribute = source.getAttribute(row)
    return [
      attribute.name,
      attribute.data.title,
      attribute.data.description,
      typeLabelOf(row, source),
      ...scopesOf(attribute),
      source.getSearchText?.(row),
    ].join(' ')
  }

  return filters.reduce((list, filter) => {
    const ids = (filter.values ?? []).map((value) => value.id)
    if (!ids.length) return list

    const field = getFilterFromId(filter.id)
    if (field === SEARCH_FILTER_ID) {
      const found = new Set(filterBySearchQuery(list, ids.join(','), getHaystack))
      return list.filter((row) => found.has(row))
    }

    return list.filter((row) => {
      const values = getFilterValues(field, row, source)
      if (!values) return true
      return filter.operator === 'AND'
        ? ids.every((id) => values.includes(id))
        : ids.some((id) => values.includes(id))
    })
  }, data)
}
