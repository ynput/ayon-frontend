import type { AttributeData } from '@shared/api'
import { getAttributeIcon, hasEnumOptions } from '@shared/util'

export type UIAttributeType = 'text' | 'select' | 'number' | 'checkbox' | 'datetime'

export interface UITypeWidget {
  isDefault?: boolean
  value: string | undefined
  label: string
  icon?: string
  tooltip?: string
}

export interface UITypeOption {
  value: UIAttributeType
  label: string
  icon: string
  widgets?: UITypeWidget[]
}

export const WIDGET_UNDEFINED_KEY = '__undefined___'

export const UI_TYPE_OPTIONS: UITypeOption[] = [
  {
    value: 'text',
    label: 'Text',
    icon: getAttributeIcon('text', 'string'),
    widgets: [
      {
        value: WIDGET_UNDEFINED_KEY,
        label: 'Short text',
        isDefault: true,
        tooltip: 'A short text input',
      },
      {
        value: 'markdown',
        label: 'Long text',
        tooltip: 'A multi-line text input with markdown support',
      },
    ],
  },
  { value: 'select', label: 'Select', icon: getAttributeIcon('select', 'string', true) },
  { value: 'number', label: 'Number', icon: getAttributeIcon('number', 'integer') },
  { value: 'checkbox', label: 'Checkbox', icon: getAttributeIcon('checkbox', 'boolean') },
  { value: 'datetime', label: 'Date and time', icon: getAttributeIcon('datetime', 'datetime') },
]

export const UI_TYPE_FIELDS: Record<UIAttributeType, (keyof AttributeData)[]> = {
  text: ['minLength', 'maxLength', 'regex'],
  select: ['enum'],
  number: ['ge', 'gt', 'le', 'lt'],
  checkbox: [],
  datetime: [],
}

export const UI_TYPE_EXCLUDE: Partial<Record<UIAttributeType, (keyof AttributeData)[]>> = {
  checkbox: ['example'],
}

export const backendToUiType = (
  type: AttributeData['type'] | undefined,
  enumValues?: AttributeData['enum'],
  enumResolver?: AttributeData['enumResolver'],
): UIAttributeType => {
  switch (type) {
    case 'string':
      return hasEnumOptions({ enum: enumValues, enumResolver }) ? 'select' : 'text'
    case 'list_of_strings':
      return 'select'
    case 'integer':
    case 'float':
      return 'number'
    case 'boolean':
      return 'checkbox'
    case 'datetime':
      return 'datetime'
    default:
      return 'text'
  }
}

export const uiTypeToBackend = (
  uiType: UIAttributeType,
  isDecimal: boolean,
): AttributeData['type'] => {
  switch (uiType) {
    case 'text':
      return 'string'
    case 'select':
      return 'string'
    case 'number':
      return isDecimal ? 'float' : 'integer'
    case 'checkbox':
      return 'boolean'
    case 'datetime':
      return 'datetime'
  }
}

const UI_MAPPED_BACKEND_TYPES: ReadonlyArray<AttributeData['type']> = [
  'string',
  'integer',
  'float',
  'boolean',
  'datetime',
  'list_of_strings',
]

export const getUiTypeLabel = (
  type: AttributeData['type'] | undefined,
  enumValues?: AttributeData['enum'],
  enumResolver?: AttributeData['enumResolver'],
): string => {
  // Unknown / unsupported backend types fall back to the raw type string
  // so the table doesn't mislabel them (e.g. list_of_integers, dict).
  if (!type || !UI_MAPPED_BACKEND_TYPES.includes(type)) return type ?? ''
  if (type === 'list_of_strings') return 'Select (multiple)'
  const uiType = backendToUiType(type, enumValues, enumResolver)
  return UI_TYPE_OPTIONS.find((o) => o.value === uiType)?.label ?? type
}

/** the icon the form shows for the type, so one label always has one icon */
export const getUiTypeIcon = (
  type: AttributeData['type'] | undefined,
  enumValues?: AttributeData['enum'],
  enumResolver?: AttributeData['enumResolver'],
): string => {
  if (!type || !UI_MAPPED_BACKEND_TYPES.includes(type)) return getAttributeIcon('', type)
  const uiType = backendToUiType(type, enumValues, enumResolver)
  return UI_TYPE_OPTIONS.find((o) => o.value === uiType)?.icon ?? getAttributeIcon('', type)
}
