import { Filter, getFilterFromId, Option, SEARCH_FILTER_ID } from '@ynput/ayon-react-components'
import { startCase } from 'lodash'
import type { AttributeModel } from '@shared/api'
import { ATTRIBUTE_SCOPE_OPTIONS, getUiTypeLabel } from '@shared/components'
import { filterBySearchQuery, getAttributeIcon, hasEnumOptions } from '@shared/util'

// the type as the table shows it: an enum is a "Select", not a "Text"
const getTypeLabel = ({ data }: AttributeModel) =>
  getUiTypeLabel(data.type, data.enum, data.enumResolver)

/** the values an attribute has for each filter, as the ids of that filter's options */
const FILTER_VALUES: Record<string, (attribute: AttributeModel) => string[]> = {
  scope: (attribute) => attribute.scope ?? [],
  type: (attribute) => [getTypeLabel(attribute)],
  origin: (attribute) => [attribute.builtin ? 'builtin' : 'custom'],
  inherit: (attribute) => [String(!!attribute.data.inherit)],
}

export const getAttributeFilterOptions = (attributes: AttributeModel[]): Option[] => {
  const typeIcons = new Map(
    attributes.map((attribute) => [
      getTypeLabel(attribute),
      getAttributeIcon('', attribute.data.type, hasEnumOptions(attribute.data)),
    ]),
  )
  // built-in attributes can have scopes the editor does not offer (workfile)
  const scopeLabels = new Map<string, string>([
    ...attributes
      .flatMap((attribute) => attribute.scope ?? [])
      .map((s) => [s, startCase(s)] as const),
    ...ATTRIBUTE_SCOPE_OPTIONS.map(({ value, label }) => [value, label] as const),
  ])
  return [
    {
      id: 'scope',
      label: 'Scope',
      icon: 'category',
      type: 'list_of_strings',
      operator: 'OR',
      operatorChangeable: true,
      values: [...scopeLabels].map(([id, label]) => ({ id, label })),
    },
    {
      id: 'type',
      label: 'Type',
      icon: 'text_fields',
      type: 'string',
      operator: 'OR',
      values: [...typeIcons]
        .map(([label, icon]) => ({ id: label, label, icon }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    },
    {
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
    {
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
  ]
}

const getSearchText = (attribute: AttributeModel) =>
  [
    attribute.name,
    attribute.data.title,
    attribute.data.description,
    getTypeLabel(attribute),
    ...(attribute.scope ?? []),
  ].join(' ')

/** The attributes that pass every filter, in their own order. */
export const filterAttributes = (
  attributes: AttributeModel[],
  filters: Filter[],
): AttributeModel[] =>
  filters.reduce((list, filter) => {
    const ids = (filter.values ?? []).map((value) => value.id)
    if (!ids.length) return list

    const field = getFilterFromId(filter.id)
    if (field === SEARCH_FILTER_ID) {
      const found = new Set(filterBySearchQuery(list, ids.join(','), getSearchText))
      return list.filter((attribute) => found.has(attribute))
    }

    const getValues = FILTER_VALUES[field]
    if (!getValues) return list
    return list.filter((attribute) => {
      const values = getValues(attribute)
      return filter.operator === 'AND'
        ? ids.every((id) => values.includes(id))
        : ids.some((id) => values.includes(id))
    })
  }, attributes)
