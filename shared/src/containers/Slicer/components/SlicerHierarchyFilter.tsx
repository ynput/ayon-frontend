import { forwardRef, useEffect, useMemo, useState } from 'react'
import { Filter, SearchFilter, SearchFilterRef } from '@ynput/ayon-react-components'
import styled from 'styled-components'
import type { AttributeModel } from '@shared/api'
import type { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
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
  padding: 0 4px 4px;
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
        if (attrib[name] !== undefined && attrib[name] !== null) values[name].push(attrib[name])
      }
      for (const tag of (row.data?.tags as string[] | undefined) ?? []) tags.add(tag)
      if (row.subRows?.length) walk(row.subRows)
    }
  }
  walk(rows)

  return { attributes: values, tags: [...tags] }
}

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

    const { options } = useBuildFilterOptions({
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
      const queryFilter = clientFilterToQueryFilter(resolvedFilters)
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
