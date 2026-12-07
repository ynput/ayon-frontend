import type { EnumItem, IconModel } from '@shared/api/generated/attributes'

type EnumSource =
  | { enum?: unknown[] | null; enumResolver?: string | null; enumResolverSettings?: unknown }
  | undefined
  | null

// Static options or a backend resolver both make an attribute an enum
export const hasEnumOptions = (data: EnumSource): boolean =>
  !!data?.enum?.length || !!data?.enumResolver

// Static options are already there, only a resolver needs a request
export const hasEnumResolver = (data: EnumSource): boolean => !!data?.enumResolver

export const sortKeysDeep = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortKeysDeep)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, nestedValue]) => [key, sortKeysDeep(nestedValue)]),
    )
  }
  return value
}

// Addon icons arrive as templates ("{addon_url}/icons/x.png") that only /api/actions expands
const isUnresolvedTemplate = (icon?: string | null) => !!icon && icon.includes('{')

// FE only: `shape` is set where the source is known to be people (users resolver, assignees)
export type EnumIconModel = IconModel & { shape?: 'circle' }

export type EnumIconVisual =
  | { kind: 'image'; src: string; shape: 'square' | 'circle' }
  | { kind: 'icon'; name: string; color?: string }

const isImageUrl = (icon: string) => /^(\/|\.\/|\.\.\/|https?:\/\/)/.test(icon)

export const getEnumIconVisual = (icon: EnumItem['icon']): EnumIconVisual | undefined => {
  if (!icon) return undefined
  if (typeof icon === 'string') {
    if (isUnresolvedTemplate(icon)) return undefined
    // fallback for plain strings: icon names, unless one is an image url
    if (!isImageUrl(icon)) return { kind: 'icon', name: icon }
    return { kind: 'image', src: icon, shape: 'square' }
  }
  const model = icon as EnumIconModel
  if (model.type !== 'url') {
    return model.name
      ? { kind: 'icon', name: model.name, color: model.color ?? undefined }
      : undefined
  }
  if (!model.url || isUnresolvedTemplate(model.url)) return undefined
  return { kind: 'image', src: model.url, shape: model.shape === 'circle' ? 'circle' : 'square' }
}

// Props for option lists that take an icon name and an image url separately
export const getEnumOptionVisual = (item: {
  icon?: EnumItem['icon']
  color?: string | null
}): { icon?: string; img?: string; color?: string } => {
  const visual = getEnumIconVisual(item.icon)
  return {
    icon: visual?.kind === 'icon' ? visual.name : undefined,
    img: visual?.kind === 'image' ? visual.src : undefined,
    color: item.color ?? (visual?.kind === 'icon' ? visual.color : undefined),
  }
}

export const userAvatarIcon = (name: string): EnumIconModel => ({
  type: 'url',
  url: `/api/users/${encodeURIComponent(name)}/avatar`,
  shape: 'circle',
})

export const normalizeEnumItems = <T extends { icon?: EnumItem['icon'] }>(
  items: T[],
  resolver?: string | null,
): T[] => {
  // users resolver images are avatars
  if (resolver !== 'users') return items
  return items.map((item) =>
    item.icon && typeof item.icon === 'object' && item.icon.type === 'url'
      ? { ...item, icon: { ...item.icon, shape: 'circle' } as EnumIconModel }
      : item,
  )
}

export const getEnumErrorText = (message?: string): string =>
  message ? `Could not load options: ${message}` : 'Could not load options'

// Dropdown renders its error through CSS `content: '...'`, where quotes and backslashes break out
export const toDropdownErrorText = (text?: string): string | undefined =>
  text?.replace(/'/g, '’').replace(/[\\\n]/g, ' ')

type HideableEnumItem = { value: string | number | boolean; hidden?: boolean }

// Hidden items are kept only while selected, so an existing value still shows its label
export const getSelectableEnumItems = <T extends HideableEnumItem>(
  items: T[],
  selectedValues: (string | number | boolean)[] = [],
): T[] => {
  if (!items.some((item) => item.hidden)) return items
  const selected = new Set(selectedValues.map(String))
  return items.filter((item) => !item.hidden || selected.has(String(item.value)))
}

// Same rule for user lists keyed by name (inactive or unlicensed users are hidden)
export const getSelectableAssignees = <T extends { name: string; hidden?: boolean }>(
  users: T[],
  assigned: string[] = [],
): T[] => {
  if (!users.some((user) => user.hidden)) return users
  return users.filter((user) => !user.hidden || assigned.includes(user.name))
}

// Params the app fills in from where the attribute is used, never from the saved resolver settings
export const ENUM_CONTEXT_PARAMS = ['project_name', 'user'] as const

export type EnumContextParam = (typeof ENUM_CONTEXT_PARAMS)[number]

type AcceptedParams = Record<string, unknown> | undefined | null

export const isEnumContextParam = (name: string): name is EnumContextParam =>
  (ENUM_CONTEXT_PARAMS as readonly string[]).includes(name)

export const getEnumContextParams = (acceptedParams: AcceptedParams): EnumContextParam[] =>
  ENUM_CONTEXT_PARAMS.filter((name) => name in (acceptedParams || {}))
