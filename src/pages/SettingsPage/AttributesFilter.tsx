import { FC, useEffect, useMemo, useState } from 'react'
import { Filter, SearchFilter } from '@ynput/ayon-react-components'
import type { AttributeModel } from '@shared/api'
import { getAttributeFilterOptions } from './filterAttributes'

interface AttributesFilterProps {
  attributes: AttributeModel[]
  filters: Filter[]
  onChange: (filters: Filter[]) => void
}

const AttributesFilter: FC<AttributesFilterProps> = ({ attributes, filters, onChange }) => {
  const options = useMemo(() => getAttributeFilterOptions(attributes), [attributes])

  // a filter being built is local, the table gets it once it is finished
  const [localFilters, setLocalFilters] = useState(filters)
  useEffect(() => setLocalFilters(filters), [filters])

  return (
    <SearchFilter
      options={options}
      filters={localFilters}
      onChange={setLocalFilters}
      onFinish={onChange}
      enableGlobalSearch
      enableAutosuggestion={false}
      enableMultipleSameFilters={false}
      style={{ flex: 1, minWidth: 160 }}
    />
  )
}

export default AttributesFilter
