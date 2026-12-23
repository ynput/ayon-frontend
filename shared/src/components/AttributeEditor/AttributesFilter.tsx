import { useEffect, useMemo, useState } from 'react'
import { Filter, SearchFilter, type SearchFilterProps } from '@ynput/ayon-react-components'
import type { AttributeScopeOption } from './AttributeEditorForm'
import {
  getAttributeFilterOptions,
  type AttributeFilterField,
  type AttributeFilterSource,
} from './filterAttributes'

export interface AttributesFilterProps<T>
  extends Omit<SearchFilterProps, 'options' | 'filters' | 'onChange' | 'onFinish'> {
  /** all the attributes, not the filtered ones: the types and scopes to pick come from them */
  data: T[]
  source: AttributeFilterSource<T>
  fields: AttributeFilterField[]
  scopeOptions?: AttributeScopeOption[]
  filters: Filter[]
  onChange: (filters: Filter[]) => void
}

/** The search and filter bar of an `AttributesTable`. Filter its rows with `filterAttributes`. */
export const AttributesFilter = <T,>({
  data,
  source,
  fields,
  scopeOptions,
  filters,
  onChange,
  style,
  ...props
}: AttributesFilterProps<T>) => {
  const options = useMemo(
    () => getAttributeFilterOptions(data, source, fields, scopeOptions),
    [data, source, fields, scopeOptions],
  )

  // a filter being built is local, the table gets it once it is finished
  const [localFilters, setLocalFilters] = useState(filters)
  useEffect(() => setLocalFilters(filters), [filters])

  return (
    <SearchFilter
      enableGlobalSearch
      enableAutosuggestion={false}
      enableMultipleSameFilters={false}
      {...props}
      options={options}
      filters={localFilters}
      onChange={setLocalFilters}
      onFinish={onChange}
      style={{ flex: 1, minWidth: 160, ...style }}
    />
  )
}
