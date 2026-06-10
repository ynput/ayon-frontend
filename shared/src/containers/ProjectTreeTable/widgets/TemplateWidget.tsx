import { FC, useMemo } from 'react'

export interface TableRow {
  [key: string]: any
}

interface TemplateWidgetProps {
  row: TableRow
  template: string
}

type TemplateContext = Record<string, any>

const TEMPLATE_RE = /\{([^}]+)\}/g

const isTruthy = (value: any) => value !== null && value !== undefined && value !== ''

export const TEMPLATE_MAPPING: Record<string, string> = {
  'folder.id': 'folderId',
  'folder.name': 'folder',
  'product.name': 'product',
  'product.type': 'productType',
  'product.baseType': 'productBaseType',
  'product.icon': 'icon',
  'task.name': 'taskType',
  'task.label': 'taskLabel',
  'version.name': 'versionName',
  'version.version': 'version',
  'version.icon': 'icon',
  parents: 'parents',
}

const buildTemplateContext = (row: TableRow): TemplateContext => {
  const context: TemplateContext = {
    row,
    attrib: row.attrib ?? {},
    links: row.links ?? {},
  }

  for (const [path, rowKey] of Object.entries(TEMPLATE_MAPPING)) {
    const keys = path.split('.')
    let current = context
    for (let i = 0; i < keys.length - 1; i++) {
      if (!current[keys[i]]) current[keys[i]] = {}
      current = current[keys[i]]
    }
    current[keys[keys.length - 1]] = row[rowKey]
  }

  // Ensure parents has default
  context.parents = context.parents ?? []

  return context
}

const resolvePath = (path: string, context: TemplateContext): any => {
  return path.split('.').reduce((obj, key) => obj?.[key], context)
}

const evaluateSingleExpression = (expression: string, context: TemplateContext): any => {
  expression = expression.trim()

  // parents[-1]
  const indexMatch = expression.match(/^([\w.]+)\[(-?\d+)\]$/)

  if (indexMatch) {
    const [, basePath, rawIndex] = indexMatch

    const value = resolvePath(basePath, context)

    if (!Array.isArray(value)) {
      return ''
    }

    const index = Number(rawIndex)

    const realIndex = index < 0 ? value.length + index : index

    return value[realIndex]
  }

  // parents[-2:]
  // parents[1:]
  // parents[:-1]
  // parents[1:3]
  const sliceMatch = expression.match(/^([\w.]+)\[(-?\d*)?:(-?\d*)?\]$/)

  if (sliceMatch) {
    const [, basePath, rawStart, rawEnd] = sliceMatch

    const value = resolvePath(basePath, context)

    if (!Array.isArray(value)) {
      return ''
    }

    const start =
      rawStart === '' ? undefined : rawStart !== undefined ? Number(rawStart) : undefined

    const end = rawEnd === '' ? undefined : rawEnd !== undefined ? Number(rawEnd) : undefined

    return value.slice(start, end)
  }

  return resolvePath(expression, context)
}

const evaluateExpression = (expression: string, context: TemplateContext): any => {
  // task.label or task.name

  const options = expression.split(/\s+or\s+/).map((x) => x.trim())

  for (const option of options) {
    const value = evaluateSingleExpression(option, context)

    if (isTruthy(value)) {
      return value
    }
  }

  return ''
}

const stringifyValue = (value: any): string => {
  if (Array.isArray(value)) {
    return value.join(' / ')
  }

  if (value === null || value === undefined) {
    return ''
  }

  return String(value)
}

export const evaluateTemplate = (template: string, row: TableRow): string => {
  const context = buildTemplateContext(row)

  return template.replace(TEMPLATE_RE, (_, expression: string) => {
    const value = evaluateExpression(expression, context)

    return stringifyValue(value)
  })
}

export const TemplateWidget: FC<TemplateWidgetProps> = ({ row, template }) => {
  const value = useMemo(() => evaluateTemplate(template, row), [template, row])

  return <>{value}</>
}
