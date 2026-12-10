import React from 'react'
import {
  InputNumber,
  InputText,
  InputTextarea,
  InputSwitch,
  Dropdown,
  DefaultItemTemplate,
} from '@ynput/ayon-react-components'
import { Badge } from '../Badge'
import { FormFileUpload, FormFileDownload, type FormFileData } from './FormFile'
import type { FormOptionItem, SimpleFormField } from '@shared/api'
import type { SimpleFormValue } from './types'

const DropdownItemTemplate = (option: FormOptionItem, _isActive: boolean, isSelected: boolean) => {
  const endContent = (
    <>
      <div style={{ flex: 1 }} />
      {option.badges && option.badges.map((badge, index) => <Badge key={index} label={badge} />)}
    </>
  )
  return (
    <DefaultItemTemplate
      option={option}
      dataKey={'value'}
      labelKey={'label'}
      value={[`${option.value}`]}
      selected={isSelected ? [`${option.value}`] : []}
      endContent={endContent}
    />
  )
}

// Dropdown works with string ids; option values can be numbers or booleans
const toDropdownOptions = (options: FormOptionItem[] = []) =>
  options.map((option) => ({ ...option, value: `${option.value}` }))

const toOptionValue = (options: FormOptionItem[] = [], selected: string) =>
  options.find((option) => `${option.value}` === selected)?.value ?? selected

export interface FormFieldProps {
  field: SimpleFormField
  value: SimpleFormValue
  onChange: (value: SimpleFormValue) => void
  /** a constraint the value breaks: the input shows it as invalid */
  error?: string
}

/**
 * Renders the input for a single (non-label) field. `field` is expected to
 * already be the *effective* field - static definition with any matching
 * rule's patch (read_only/disabled/hidden/options/...) merged on top - SimpleForm
 * does that merging, this component just renders whatever it's handed.
 */
export const FormField = ({ field, value, onChange, error }: FormFieldProps) => {
  const isDisabled = !!(field.disabled || field.read_only)
  // the ARC inputs draw an error border for this class
  const inputClassName = error ? 'error' : undefined

  if (field.type === 'text') {
    const parsedValue = typeof value === 'string' ? value : ''
    if (field.multiline) {
      return (
        <InputTextarea
          value={parsedValue}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder || ''}
          disabled={isDisabled}
          className={inputClassName}
        />
      )
    }
    return (
      <InputText
        value={parsedValue}
        onChange={(e) => onChange(e.target.value)}
        placeholder={field.placeholder || ''}
        disabled={isDisabled}
        className={inputClassName}
      />
    )
  }
  if (field.type === 'boolean') {
    const parsedValue = typeof value === 'boolean' ? value : false

    const handleCheckboxEvent = (
      event: React.ChangeEvent<HTMLInputElement> | React.KeyboardEvent<HTMLInputElement>,
    ) => {
      if ('target' in event && 'checked' in event.target) {
        onChange((event.target as HTMLInputElement).checked)
      }
    }

    return (
      <InputSwitch checked={parsedValue} onChange={handleCheckboxEvent} disabled={isDisabled} />
    )
  }
  if (field.type === 'integer') {
    const parsedValue = typeof value === 'number' ? value : 0
    return (
      <InputNumber
        value={parsedValue}
        onChange={(e) => onChange(parseInt(e.target.value))}
        placeholder={field.placeholder || ''}
        disabled={isDisabled}
        className={inputClassName}
      />
    )
  }
  if (field.type === 'float') {
    const parsedValue = typeof value === 'number' ? value : 0.0
    return (
      <InputNumber
        type="number"
        value={parsedValue}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        placeholder={field.placeholder || ''}
        disabled={isDisabled}
        className={inputClassName}
      />
    )
  }

  if (field.type === 'select') {
    const parsedValue = value === undefined || value === null || value === '' ? '' : `${value}`
    return (
      <Dropdown
        widthExpand
        options={toDropdownOptions(field.options)}
        value={parsedValue ? [parsedValue] : []}
        onSelectionChange={(e) => onChange(toOptionValue(field.options, e[0]) as SimpleFormValue)}
        className={`form-field`}
        multiSelect={false}
        itemTemplate={DropdownItemTemplate}
        placeholder={field.placeholder}
        disabled={isDisabled}
      />
    )
  } // Handle select

  if (field.type === 'multiselect') {
    const parsedValue = Array.isArray(value) ? value.map((value) => `${value}`) : []
    return (
      <Dropdown
        widthExpand
        options={toDropdownOptions(field.options)}
        value={parsedValue}
        onSelectionChange={(e) =>
          onChange(e.map((selected) => toOptionValue(field.options, selected)) as SimpleFormValue)
        }
        className={`form-field`}
        multiSelect={true}
        itemTemplate={DropdownItemTemplate}
        placeholder={field.placeholder}
        disabled={isDisabled}
      />
    )
  }

  if (field.type === 'file') {
    if (value && (value as FormFileData)?.download) {
      return <FormFileDownload value={value as FormFileData} />
    }
    return (
      <FormFileUpload
        value={value as FormFileData}
        onChange={onChange}
        validExtensions={field.valid_extensions}
      />
    )
  }
}
