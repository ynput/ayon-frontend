import type { SimpleFormField } from '@shared/api'
import { isEmpty, type FieldPatchMap } from './ruleEngine'
import type { SimpleFormValue, SimpleFormValueDict } from './types'

/** fieldName -> the message to show under that field */
export type SimpleFormErrors = Record<string, string>

// a pattern a JS RegExp can't compile (Python-only syntax) is skipped, not reported to the user
const matchesPattern = (pattern: string, value: string) => {
  try {
    return new RegExp(pattern).test(value)
  } catch {
    console.warn(`SimpleForm: invalid regex ${pattern}`)
    return true
  }
}

// a switch always has a value and a label has none: `required` means nothing for them
const CAN_BE_EMPTY: SimpleFormField['type'][] = [
  'text',
  'select',
  'multiselect',
  'integer',
  'float',
  'file',
]

/**
 * The constraint a field states on its value: `required`, then `regex` for text and `min`/`max`
 * for integer and float (the server form builder offers no others). As in an HTML form, an empty
 * value only fails `required`. Same regex/min/max checks and messages as validateUpdateEntities.
 */
export const getFieldError = (
  field: SimpleFormField,
  value: SimpleFormValue,
): string | undefined => {
  // a cleared number input gives NaN (parseInt/parseFloat of ''), that is an empty value
  if (isEmpty(value) || Number.isNaN(value)) {
    return field.required && CAN_BE_EMPTY.includes(field.type) ? 'Required' : undefined
  }
  if (field.type === 'text') {
    if (typeof value !== 'string') return
    if (field.regex && !matchesPattern(field.regex, value)) {
      return `Must match pattern ${field.regex}`
    }
  }
  if (field.type === 'integer' || field.type === 'float') {
    if (typeof value !== 'number') return
    if (field.min != null && value < field.min) return `Must be ≥ ${field.min}`
    if (field.max != null && value > field.max) return `Must be ≤ ${field.max}`
  }
}

/**
 * Errors of the fields as the user sees them now, rule patches applied. A field the user can't
 * edit (hidden, disabled or read only, statically or by a rule, the same test as FormField) is not
 * checked: its value comes from the form or a rule, and an error there could never be fixed.
 */
export const getFieldErrors = (
  fields: SimpleFormField[],
  patches: FieldPatchMap,
  values: SimpleFormValueDict,
): SimpleFormErrors => {
  const errors: SimpleFormErrors = {}
  for (const field of fields) {
    const effective = { ...field, ...patches[field.name] } as SimpleFormField
    if (effective.type === 'hidden' || effective.hidden) continue
    if (effective.disabled || effective.read_only) continue
    const error = getFieldError(effective, values[field.name])
    if (error) errors[field.name] = error
  }
  return errors
}
