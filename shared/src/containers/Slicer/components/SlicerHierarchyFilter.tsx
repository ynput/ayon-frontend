import { forwardRef, useEffect, useMemo, useState } from 'react'
import { Filter, Option, SearchFilter, SearchFilterRef } from '@ynput/ayon-react-components'
import styled from 'styled-components'
import type { AttributeModel } from '@shared/api'
import type {
  QueryCondition,
  QueryFilter,
} from '@shared/containers/ProjectTreeTable/types/operations'
import { useBuildFilterOptions } from '@shared/components/SearchFilter/useBuildFilterOptions'
import { resolveEnumCustomValues } from '@shared/components/SearchFilter/resolveEnumCustomValues'
import type { BuildFilterOptions } from '@shared/components/SearchFilter/useBuildFilterOptions'
import {
  clientFilterToQueryFilter,
  queryFilterToClientFilter,
} from '@shared/containers/ProjectTreeTable/utils'
import type { SimpleTableRow } from '@shared/containers/SimpleTable/SimpleTable.types'
import { usePowerpack } from '@shared/context'

const Wrapper = styled.div`
  padding: 4px;
`

type AttributeValues = NonNullable<BuildFilterOptions['data']['attributes']>

// the folders' values suggested in the filter, per attribute (dates are left out: the tree filters
// in the browser and cannot resolve relative dates)
const collectFolderValues = (rows: SimpleTableRow[], attributes: AttributeModel[]) => {
  const names = attributes
    .filter((attribute) => attribute.data.type !== 'datetime')
    .map((attribute) => attribute.name)
  const values: AttributeValues = Object.fromEntries(names.map((name) => [name, []]))
  const tags = new Set<string>()

  const walk = (rows: SimpleTableRow[]) => {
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

interface SlicerHierarchyFilterProps {
  projectName: string
  rows: SimpleTableRow[]
  folderAttributes: AttributeModel[]
  filter?: QueryFilter
  onChange: (filter: QueryFilter | undefined) => void
}

// the standard search filter, for the folders of the tree
const SlicerHierarchyFilter = forwardRef<SearchFilterRef, SlicerHierarchyFilterProps>(
  ({ projectName, rows, folderAttributes, filter, onChange }, ref) => {
    const { powerLicense } = usePowerpack()

    const data = useMemo(
      () => collectFolderValues(rows, folderAttributes),
      [rows, folderAttributes],
    )

    const { options: builtOptions } = useBuildFilterOptions({
      filterTypes: ['folderType', 'status', 'tags', 'attributes'],
      projectNames: projectName ? [projectName] : [],
      scope: 'folder',
      data,
      config: {
        enableExcludes: powerLicense,
        enableOperatorChange: powerLicense,
        enableRelativeValues: true,
        prefixes: { attributes: 'attrib.' },
      },
      power: powerLicense,
    })
    const options = useExactValueIds(builtOptions, data.attributes)
    const integerListKeys = useMemo(
      () =>
        new Set(
          folderAttributes
            .filter((attribute) => attribute.data.type === 'list_of_integers')
            .map((attribute) => `attrib.${attribute.name}`),
        ),
      [folderAttributes],
    )

    const filters = useMemo(() => queryFilterToClientFilter(filter, options), [filter, options])
    // the filters while they are being edited
    const [localFilters, setLocalFilters] = useState<Filter[]>(filters)
    useEffect(() => {
      setLocalFilters(filters)
    }, [JSON.stringify(filters)])

    const handleFinish = (newFilters: Filter[]) => {
      // text typed into an enum attribute filter becomes the enum items it matches
      const resolvedFilters = resolveEnumCustomValues(newFilters, options)
      // the saved query may not change (text resolving to values already selected)
      setLocalFilters(resolvedFilters)
      const queryFilter = withIntegerListValues(
        clientFilterToQueryFilter(resolvedFilters),
        integerListKeys,
      )
      onChange(queryFilter.conditions?.length ? queryFilter : undefined)
    }

    return (
      <Wrapper>
        <SearchFilter
          ref={ref}
          compact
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

SlicerHierarchyFilter.displayName = 'SlicerHierarchyFilter'

export default SlicerHierarchyFilter
