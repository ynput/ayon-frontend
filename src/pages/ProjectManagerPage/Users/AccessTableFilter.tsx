import { forwardRef, useEffect, useMemo, useState } from 'react'
import {
  type Filter,
  type Option,
  SearchFilter,
  type SearchFilterRef,
} from '@ynput/ayon-react-components'
import type { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
import {
  clientFilterToQueryFilter,
  queryFilterToClientFilter,
} from '@shared/containers/ProjectTreeTable/utils'
import { FilterRow } from './ProjectUserAccess.styled'

interface AccessTableFilterProps {
  options: Option[]
  filter?: QueryFilter
  /** icons instead of labels, for the narrow table */
  compact?: boolean
  onChange: (filter: QueryFilter | undefined) => void
}

/** The filter bar of the users or the access groups, below their header */
const AccessTableFilter = forwardRef<SearchFilterRef, AccessTableFilterProps>(
  ({ options, filter, compact, onChange }, ref) => {
    const filters = useMemo(() => queryFilterToClientFilter(filter, options), [filter, options])
    // the filters while they are being edited
    const [localFilters, setLocalFilters] = useState<Filter[]>(filters)
    useEffect(() => {
      setLocalFilters(filters)
    }, [JSON.stringify(filters)])

    const handleFinish = (newFilters: Filter[]) => {
      const queryFilter = clientFilterToQueryFilter(newFilters)
      onChange(queryFilter.conditions?.length ? queryFilter : undefined)
    }

    return (
      <FilterRow>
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
      </FilterRow>
    )
  },
)

AccessTableFilter.displayName = 'AccessTableFilter'

export default AccessTableFilter
