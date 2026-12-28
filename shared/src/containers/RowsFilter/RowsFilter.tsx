import { forwardRef, useEffect, useMemo, useRef, useState } from 'react'
import { isEqual } from 'lodash'
import { Filter, Option, SearchFilter, SearchFilterRef } from '@ynput/ayon-react-components'
import styled from 'styled-components'
import type { AttributeModel } from '@shared/api'
import type {
  QueryCondition,
  QueryFilter,
} from '@shared/containers/ProjectTreeTable/types/operations'
import { useBuildFilterOptions } from '@shared/components/SearchFilter/useBuildFilterOptions'
import { resolveEnumCustomValues } from '@shared/components/SearchFilter/resolveEnumCustomValues'
import type {
  BuildFilterOptions,
  FilterFieldType,
  ScopeWithFilterTypes,
} from '@shared/components/SearchFilter/useBuildFilterOptions'
import {
  clientFilterToQueryFilter,
  queryFilterToClientFilter,
} from '@shared/containers/ProjectTreeTable/utils'
import { usePowerpack } from '@shared/context'

const Wrapper = styled.div`
  padding: 4px;
`

// the rows' entities: a SimpleTable row, or any row with these fields
export interface FilterableRow {
  data?: { [key: string]: any }
  subRows?: FilterableRow[]
}

type AttributeValues = NonNullable<BuildFilterOptions['data']['attributes']>

// the rows' values suggested in the filter, per attribute (dates are left out: the rows are filtered
// in the browser, which cannot resolve relative dates)
const collectValues = (rows: FilterableRow[], attributes: AttributeModel[]) => {
  const names = attributes
    .filter((attribute) => attribute.data.type !== 'datetime')
    .map((attribute) => attribute.name)
  const values: AttributeValues = Object.fromEntries(names.map((name) => [name, []]))
  const tags = new Set<string>()

  const walk = (rows: FilterableRow[]) => {
    for (const row of rows) {
      const attrib = (row.data?.attrib ?? {}) as Record<string, AttributeValues[string][number]>
      for (const name of names) {
        const value = attrib[name]
        if (value === undefined || value === null) continue
        // a list suggests each of its items, not the whole list
        if (Array.isArray(value)) values[name].push(...value)
        else values[name].push(value)
      }
      for (const tag of (row.data?.tags as string[] | undefined) ?? []) tags.add(tag)
      if (row.subRows?.length) walk(row.subRows)
    }
  }
  walk(rows)

  return { attributes: values, tags: [...tags] }
}

// The shared option builder slugs the suggested values (1.5 becomes 15, Shot_A becomes shota) for
// the server's filters. The tree compares exact values, so a suggestion's id is its value again.
const useExactValueIds = (options: Option[], values: AttributeValues): Option[] =>
  useMemo(
    () =>
      options.map((option) => {
        const name = option.id.startsWith('attrib.') ? option.id.slice('attrib.'.length) : null
        const raw = name && values[name] ? new Set(values[name].map(String)) : null
        if (!raw?.size || !option.values) return option
        return {
          ...option,
          values: option.values.map((value) =>
            value.label && raw.has(value.label) ? { ...value, id: value.label } : value,
          ),
        }
      }),
    [options, values],
  )

// the filter sends list items as text: integer lists compare as numbers
const withIntegerListValues = (filter: QueryFilter, integerListKeys: Set<string>): QueryFilter => ({
  ...filter,
  conditions: filter.conditions?.map((node) => {
    if ('conditions' in node) return withIntegerListValues(node, integerListKeys)
    const condition = node as QueryCondition
    if (!integerListKeys.has(condition.key) || !Array.isArray(condition.value)) return condition
    return { ...condition, value: condition.value.map(Number) }
  }),
})

export interface RowsFilterProps {
  projectName: string
  scope: ScopeWithFilterTypes['scope']
  filterTypes: FilterFieldType[]
  rows: FilterableRow[]
  // the scope's attributes the user can read
  attributes: AttributeModel[]
  // fields of the page's own, before the standard ones
  extraOptions?: Option[]
  // icons instead of labels, for a narrow panel
  compact?: boolean
  filter?: QueryFilter
  onChange: (filter: QueryFilter | undefined) => void
}

// the standard search filter, for rows that are filtered in the browser (matchesFolderFilter)
const RowsFilter = forwardRef<SearchFilterRef, RowsFilterProps>(
  (
    {
      projectName,
      scope,
      filterTypes,
      rows,
      attributes,
      extraOptions,
      compact = true,
      filter,
      onChange,
    },
    ref,
  ) => {
    const { powerLicense } = usePowerpack()

    const data = useMemo(() => collectValues(rows, attributes), [rows, attributes])

    const { options: builtOptions } = useBuildFilterOptions({
      filterTypes,
      projectNames: projectName ? [projectName] : [],
      scope,
      data,
      config: {
        enableExcludes: powerLicense,
        enableOperatorChange: powerLicense,
        enableRelativeValues: true,
        prefixes: { attributes: 'attrib.' },
      },
      power: powerLicense,
    })
    const exactOptions = useExactValueIds(builtOptions, data.attributes)
    const options = useMemo(
      () => (extraOptions ? [...extraOptions, ...exactOptions] : exactOptions),
      [extraOptions, exactOptions],
    )
    const integerListKeys = useMemo(
      () =>
        new Set(
          attributes
            .filter((attribute) => attribute.data.type === 'list_of_integers')
            .map((attribute) => `attrib.${attribute.name}`),
        ),
      [attributes],
    )

    const filters = useMemo(() => queryFilterToClientFilter(filter, options), [filter, options])
    // the filters while they are being edited
    const [localFilters, setLocalFilters] = useState<Filter[]>(filters)
    useEffect(() => {
      setLocalFilters(filters)
    }, [JSON.stringify(filters)])

    // the bar can finish the same change twice, before the first one is back in `filter`
    const lastConditions = useRef(filter?.conditions)
    lastConditions.current = filter?.conditions

    const handleFinish = (newFilters: Filter[]) => {
      // text typed into an enum attribute filter becomes the enum items it matches
      const resolvedFilters = resolveEnumCustomValues(newFilters, options)
      // the saved query may not change (text resolving to values already selected)
      setLocalFilters(resolvedFilters)
      const queryFilter = withIntegerListValues(
        clientFilterToQueryFilter(resolvedFilters),
        integerListKeys,
      )
      const conditions = queryFilter.conditions ?? []
      if (isEqual(conditions, lastConditions.current ?? [])) return
      lastConditions.current = conditions
      onChange(conditions.length ? queryFilter : undefined)
    }

    return (
      <Wrapper>
        <SearchFilter
          ref={ref}
          compact={compact}
          options={options}
          filters={localFilters}
          onChange={setLocalFilters}
          onFinish={handleFinish}
          enableMultipleSameFilters={false}
          enableGlobalSearch={false}
        />
      </Wrapper>
    )
  },
)

RowsFilter.displayName = 'RowsFilter'

export default RowsFilter
