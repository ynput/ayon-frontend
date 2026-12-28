import { toast } from 'react-toastify'
import { ParsedClipboardData } from './clipboardTypes'

export const clipboardError = (error: string) => toast.error(error)

// Parse clipboard text into rows and columns
export const parseClipboardText = (clipboardText: string): ParsedClipboardData[] => {
  // trim all whitespace but tabs: a row's empty first or last cell ends in a tab, and dropping it
  // shifts the values or turns a two-cell row into one value pasted into every cell
  const rows = clipboardText.replace(/^[^\S\t]+|[^\S\t]+$/g, '').split('\n')
  const parsedData: ParsedClipboardData[] = []

  // Store original column order for validation
  const origColumnOrder: string[] = []

  // Parse each row into values
  rows.forEach((row) => {
    const rowValues = row.split('\t')
    parsedData.push({ values: rowValues, colIds: origColumnOrder })
  })

  return parsedData
}

// Process a field value based on its type
export const processFieldValue = (
  value: string,
  fieldValueType: 'string' | 'number' | 'boolean' | 'array',
): any => {
  if (fieldValueType === 'array') {
    try {
      if (value === '') {
        return []
      }
      // Try to parse as JSON first (for copied arrays)
      try {
        const parsed = JSON.parse(value)
        return Array.isArray(parsed) ? parsed : [parsed]
      } catch {
        // If not valid JSON, treat as comma-separated values
        return value.includes(',') ? value.split(',').map((v) => v.trim()) : [value]
      }
    } catch {
      // Fallback to single-item array if parsing fails
      return [value]
    }
  } else if (fieldValueType === 'number') {
    return Number(value) || 0
  } else if (fieldValueType === 'boolean') {
    return value.toLowerCase() === 'true' || value === '1' || value.toLowerCase() === 'yes'
  }

  // Default string handling
  return value
}
