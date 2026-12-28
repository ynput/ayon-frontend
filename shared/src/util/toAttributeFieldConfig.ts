import type { AttributeDataType, AttributeFieldConfig } from '@ynput/ayon-react-components'
import type { AttributeData } from '@shared/api'
import { getEnumOptionVisual, hasEnumOptions } from './attributeEnum'
import { getAttributeIcon } from './getAttributeIcon'

type AttributeLike = {
  name: string
  data?: AttributeData
  /** set by useAttributeEnums when the enum's resolver failed */
  enumError?: string
}

/** An attribute definition as the form fields of ayon-react-components (AttributeFields) take it */
export const toAttributeFieldConfig = (
  { name, data, enumError }: AttributeLike,
  overrides?: Partial<AttributeFieldConfig>,
): AttributeFieldConfig => ({
  name,
  label: data?.title || name,
  dataType: (data?.type || 'string') as AttributeDataType,
  enum: data?.enum?.map((item) => {
    const { icon, img, color } = getEnumOptionVisual(item)
    return { value: item.value, label: item.label, icon: icon ?? img, color }
  }),
  icon: getAttributeIcon(name, data?.type, hasEnumOptions(data)),
  helperText: enumError,
  ...overrides,
})
