import { ACTION_REF_TYPES, type ActionRefType, type MarkdownAction } from '../types'

// `[label](type:value)` of an action, e.g. `[Approved](status:Approved)`
export const ACTION_SOURCE = `\\[([^\\]\\n]+)\\]\\((${ACTION_REF_TYPES.join('|')}):([^)\\s]+)\\)`

// like mention ids, spaces are encoded so the link survives markdown parsing (and brackets,
// which would end it)
export const encodeActionValue = (value: string) =>
  value.replaceAll(' ', '%20').replaceAll('(', '%28').replaceAll(')', '%29')

export const decodeActionValue = (value: string) => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export const isActionType = (type: string): type is ActionRefType =>
  (ACTION_REF_TYPES as readonly string[]).includes(type)

// The action of a link url like `status:Approved`, or null for any other link
export const parseActionLink = (
  url: string | null | undefined,
): { type: ActionRefType; value: string } | null => {
  if (!url) return null
  const index = url.indexOf(':')
  if (index < 1) return null
  const type = url.slice(0, index)
  const value = url.slice(index + 1)
  if (!value || !isActionType(type)) return null
  return { type, value: decodeActionValue(value) }
}

/**
 * The actions in markdown, in the order they are written. Actions inside code are code.
 */
export const getMarkdownActions = (markdown: string): MarkdownAction[] => {
  const text = markdown.replace(/^\s*(```|~~~)[\s\S]*?^\s*\1\s*$/gm, '').replace(/`[^`\n]*`/g, '')
  return Array.from(text.matchAll(new RegExp(ACTION_SOURCE, 'g'))).map(
    ([, label, type, value]) => ({
      type: type as ActionRefType,
      value: decodeActionValue(value),
      label,
    }),
  )
}

/**
 * The action of a type in markdown. There should only be one of each type, if there are more the
 * last one wins.
 */
export const getMarkdownAction = (
  markdown: string,
  type: ActionRefType,
): MarkdownAction | undefined =>
  getMarkdownActions(markdown)
    .filter((action) => action.type === type)
    .pop()
