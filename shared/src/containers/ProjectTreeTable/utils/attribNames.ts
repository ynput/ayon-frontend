import type { SortingState, VisibilityState } from '@tanstack/react-table'
import type { EntityScope } from '../types/table'
import { checkColumnVisibility } from './checkColumnVisibility'
import { getScopedColumnId, parseScopedColumnId } from './columnIds'

type AttributeLike = { name: string; scope?: readonly string[] }

export type AttribNamesByScope = Partial<Record<EntityScope, string[]>>

/**
 * The attributes a table loads for each scope: 'primary' for the rows' own entities, the
 * entity type of a parent (e.g. 'folder' for `folder_attrib_*` columns) for the parents.
 * Those are the visible attribute columns, the group-by attribute (rows are put into groups
 * on the client) and the sorted attribute columns (the hierarchy sorts on the client).
 * Visibility is resolved like the table resolves it (resolveColumnVisibility): the saved
 * value, else the default.
 */
export const getRequiredAttribNames = ({
  attributes,
  columnVisibility = {},
  defaultColumnVisibility,
  scopes = ['primary'],
  groupBy,
  sorting = [],
}: {
  attributes: readonly AttributeLike[]
  columnVisibility?: VisibilityState
  defaultColumnVisibility?: VisibilityState
  scopes?: EntityScope[]
  groupBy?: string // 'attrib.<name>' groups by an attribute
  sorting?: SortingState
}): AttribNamesByScope => {
  const known = new Set(attributes.map(({ name }) => name))
  const names = new Map<EntityScope, Set<string>>(scopes.map((scope) => [scope, new Set()]))
  const add = (scope: EntityScope, name: string) => {
    if (known.has(name)) names.get(scope)?.add(name)
  }

  for (const scope of scopes) {
    for (const { name } of attributes) {
      const id = getScopedColumnId(scope, name, true)
      const isVisible =
        columnVisibility[id] ?? checkColumnVisibility({}, id, defaultColumnVisibility)
      if (isVisible) add(scope, name)
    }
  }
  if (groupBy?.startsWith('attrib.')) add('primary', groupBy.slice('attrib.'.length))
  for (const sort of sorting) {
    if (typeof sort.id !== 'string') continue
    const { scope, field, isAttrib } = parseScopedColumnId(sort.id)
    if (isAttrib) add(scope, field)
  }

  return Object.fromEntries(
    [...names].map(([scope, scopeNames]) => [scope, [...scopeNames].sort()]),
  ) as AttribNamesByScope
}

// the names of the attributes that apply to an entity type
export const filterAttribNamesByScope = (
  names: readonly string[] = [],
  attributes: readonly AttributeLike[],
  entityType: string,
): string[] => {
  const scopes = new Map(attributes.map((attribute) => [attribute.name, attribute.scope]))
  return names.filter((name) => scopes.get(name)?.includes(entityType) ?? true)
}

/*
 * Loaded attributes. A row loaded with `attrib(names: [...])` keeps those names in
 * `loadedAttribNames`; without one (null or undefined) it has all its attributes. A column
 * shown later is filled in for the rows that miss it (useAttribBackfill).
 */
export type LoadedAttribNames = string[] | null | undefined

// the names a query was given (a GraphQL list argument also takes a single string)
export const toLoadedAttribNames = (names: unknown): LoadedAttribNames =>
  Array.isArray(names) ? names : typeof names === 'string' ? [names] : null

export const mergeLoadedAttribNames = (
  current: LoadedAttribNames,
  added: readonly string[],
): LoadedAttribNames => (current ? [...new Set([...current, ...added])].sort() : current)

// The names a backfill may still write to an entity: the ones it misses. An entity loaded with
// all its attributes, or with these names, or edited since (see markEditedAttribs), keeps its
// newer values when an older backfill response arrives.
export const getMissingAttribNames = (
  entity: { loadedAttribNames?: LoadedAttribNames },
  names: readonly string[],
): string[] => {
  const loaded = entity.loadedAttribNames
  return loaded ? names.filter((name) => !loaded.includes(name)) : []
}

// Writes a backfill's values into an entity's attrib, only for the names it misses. `values`
// are the entity's values without the empty ones (an empty value removes a stale key).
export const fillMissingAttribs = (
  entity: { attrib?: Record<string, any>; loadedAttribNames?: LoadedAttribNames },
  values: Record<string, any>,
  names: readonly string[],
): boolean => {
  const missing = getMissingAttribNames(entity, names)
  if (!missing.length) return false
  const attrib = { ...entity.attrib }
  for (const name of missing) {
    if (name in values) attrib[name] = values[name]
    else delete attrib[name]
  }
  entity.attrib = attrib
  entity.loadedAttribNames = mergeLoadedAttribNames(entity.loadedAttribNames, missing)
  return true
}

// An optimistic edit holds the newest value of the attributes it sets: mark them loaded
export const markEditedAttribs = (
  entity: { loadedAttribNames?: LoadedAttribNames },
  attrib: object | undefined,
) => {
  if (attrib && entity.loadedAttribNames) {
    entity.loadedAttribNames = mergeLoadedAttribNames(entity.loadedAttribNames, Object.keys(attrib))
  }
}

export const isAttribPending = (
  entity: { loadedAttribNames?: LoadedAttribNames } | undefined,
  name: string,
): boolean => !!entity?.loadedAttribNames && !entity.loadedAttribNames.includes(name)

// The query arguments with the attributes of the rows' own entities. They are left out of the
// cache keys: a new column is filled in (useAttribBackfill) instead of refetching every page.
// The parents' attribute names stay in the keys, their columns are rarely toggled.
const ROW_ATTRIB_NAME_ARGS = [
  'attribNames',
  'versionAttribNames',
  'productAttribNames',
  'itemAttribNames',
  'entityAttribNames',
] as const

export const omitRowAttribNames = <T extends object>(args: T): T => {
  const rest = { ...args } as Record<string, unknown>
  for (const key of ROW_ATTRIB_NAME_ARGS) delete rest[key]
  return rest as T
}
