import { BooleanValue } from '@shared/components'
import type { AttributeModel, EnumItem } from '@shared/api'
import { EnumCellValue } from '@shared/containers/ProjectTreeTable/widgets/EnumCellValue'
import { formatDateTime } from '@shared/util'

interface UserAttributeCellProps {
  attribute: AttributeModel
  value: unknown
}

/** The value of a user attribute. Text and numbers are left to the table, see `isTextAttribute` */
const UserAttributeCell = ({ attribute, value }: UserAttributeCellProps) => {
  const { type, enum: options } = attribute.data
  if (type === 'boolean') return <BooleanValue value={value === true} />

  const values = (Array.isArray(value) ? value : [value]).filter(
    (item) => item !== undefined && item !== null && item !== '',
  )
  if (!values.length) return null
  if (type === 'datetime') return <>{formatDateTime(String(values[0]))}</>

  return (
    <EnumCellValue
      selectedOptions={values.map(
        (item): EnumItem =>
          options?.find((option) => String(option.value) === String(item)) ?? {
            value: item,
            label: String(item),
          },
      )}
      hasMultipleValues={values.length > 1}
      isMultiSelect={type?.startsWith('list_of_')}
      isReadOnly
    />
  )
}

export const isTextAttribute = ({ data }: AttributeModel) =>
  !data.enum?.length && data.type !== 'boolean' && data.type !== 'datetime'

export default UserAttributeCell
