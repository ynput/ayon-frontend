import { forwardRef, KeyboardEvent, useState, useEffect, useRef } from 'react'
import styled from 'styled-components'
import { WidgetBaseProps } from './CellWidget'
import { TextWidgetType } from './TextWidget'
import { toast } from 'react-toastify'

interface TextWidgetInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  value: string
  onCancel?: () => void
  onChange: WidgetBaseProps['onChange']
  autoFocus?: boolean
  type?: TextWidgetType
}

const StyledInput = styled.input`
  z-index: 10;
  border: none;
  outline: none;
  margin: 0;
  cursor: text;
  font-size: inherit;
  font-family: inherit;
  font-weight: inherit;
  color: inherit;
  box-sizing: border-box;
  /* fill the whole cell with a dark background and the focus outline so the field being edited stands out
     from the rest of a (large) selection, like the multiline editor */
  position: absolute;
  inset: 0;
  padding: 0 8px 0 9px;
  background-color: var(--md-sys-color-surface-container-lowest);
  box-shadow: inset 0 0 0 2px var(--md-sys-color-primary);
`

export const TextWidgetInput = forwardRef<HTMLInputElement, TextWidgetInputProps>(
  ({ value: initialValue, onChange, onCancel, autoFocus = true, type = 'string', ...props }, _) => {
    // Local state to manage input value
    const [value, setValue] = useState(initialValue)
    const inputRef = useRef<HTMLInputElement>(null)
    const escapePressed = useRef(false)
    // Enter already saved: the blur that follows (focus moving to the cell) must not save again
    const enterPressed = useRef(false)

    const originalValue = useRef(initialValue)

    // Helper function to validate and convert value based on type
    const validateAndConvertValue = (inputValue?: string): any => {
      // convert inputValue to string for consistent processing
      const inputStr =
        inputValue !== undefined && inputValue !== null ? String(inputValue).trim() : ''
      if (inputValue === undefined || inputValue === null) return ''

      // Handle empty values
      if (inputStr === '') {
        return type === 'string' ? '' : null
      }

      switch (type) {
        case 'integer':
          const intValue = parseInt(inputStr, 10)
          return isNaN(intValue) ? null : intValue
        case 'float':
          const floatValue = parseFloat(inputStr)
          return isNaN(floatValue) ? null : floatValue
        case 'string':
          return inputStr
        default:
          return inputStr
      }
    }

    // Helper function to check if the value has actually changed
    const hasValueChanged = (newValue: any): boolean => {
      const original = originalValue.current

      // For non-string types, treat empty values (null, undefined, empty string) as equivalent
      if (type !== 'string') {
        const newIsEmpty = newValue === null || newValue === undefined || newValue === ''
        const originalIsEmpty = original === null || original === undefined || original === ''

        if (newIsEmpty && originalIsEmpty) {
          return false
        }

        if (newIsEmpty !== originalIsEmpty) {
          return true
        }
      }

      return newValue !== original
    }

    // Set focus on the input when component mounts
    useEffect(() => {
      if (autoFocus && inputRef && inputRef.current) {
        inputRef.current.focus()
        // position cursor at the end of text
        inputRef.current.select()
      }
    }, [autoFocus])

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        const validatedValue = validateAndConvertValue(value)

        // Always trigger onChange on Enter, even if value hasn't changed
        if (type === 'string' || validatedValue !== null) {
          enterPressed.current = true
          onChange(validatedValue, 'Enter')
        } else {
          const fieldTypeLabel = type === 'integer' ? 'integer' : 'number'
          toast.error(`Invalid ${fieldTypeLabel} value. Please enter a valid ${fieldTypeLabel}.`)
          onCancel?.()
        }
      } else if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        escapePressed.current = true
        onCancel?.()
      }
    }

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      if (e.relatedTarget?.tagName === 'INPUT') {
        return
      }

      if (!escapePressed.current && !enterPressed.current) {
        const validatedValue = validateAndConvertValue(value)

        if (!hasValueChanged(validatedValue)) {
          onCancel?.()
          return
        }

        if (type === 'string' || validatedValue !== null) {
          onChange(validatedValue, 'Click')
        } else {
          const fieldTypeLabel = type === 'integer' ? 'integer' : 'number'
          toast.error(`Invalid ${fieldTypeLabel} value. Please enter a valid ${fieldTypeLabel}.`)
        }
      }

      // Reset the flags
      escapePressed.current = false
      enterPressed.current = false
    }

    return (
      <StyledInput
        {...props}
        ref={inputRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
      />
    )
  },
)
