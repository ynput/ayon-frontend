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
