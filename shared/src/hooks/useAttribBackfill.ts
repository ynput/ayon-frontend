import { useEffect, useRef } from 'react'
import type { LoadedAttribNames } from '@shared/containers/ProjectTreeTable/utils/attribNames'

export type AttribValuesById = Map<string, Record<string, any>>

type BackfillEntity = { id: string; loadedAttribNames?: LoadedAttribNames }

type UseAttribBackfillProps = {
  // the loaded entities of one type (memoized)
  entities: readonly BackfillEntity[]
  // the attribute names the table shows now (memoized)
  names: readonly string[]
  // loads the names for the ids: their values by id, without empty values
  load: (ids: string[], names: string[]) => Promise<AttribValuesById>
  // patches the caches: the values and the names, now loaded for the ids
  apply: (values: AttribValuesById, ids: string[], names: string[]) => void
  skip?: boolean
  chunkSize?: number
}

/**
 * Fills in a column for the rows loaded before it was shown.
 *
 * The table queries load only the attributes of the shown columns, and the names are kept
 * out of their cache keys: showing a column doesn't refetch every loaded page. New pages
 * load the new names. The rows loaded before, whose `loadedAttribNames` miss a name, get it
 * here with one query per chunk of ids. Hiding a column does nothing.
 */
export const useAttribBackfill = ({
  entities,
  names,
  load,
  apply,
  skip,
  chunkSize = 500,
}: UseAttribBackfillProps) => {
  // `${id}:${name}` being loaded, so a re-render doesn't request them again
  const requested = useRef(new Set<string>())
  const loadRef = useRef(load)
  const applyRef = useRef(apply)
  loadRef.current = load
  applyRef.current = apply

  useEffect(() => {
    if (skip || !names.length) return

    // the ids missing the same names are loaded together
    const groups = new Map<string, { names: string[]; ids: Set<string> }>()
    for (const { id, loadedAttribNames } of entities) {
      if (!loadedAttribNames) continue
      const missing = names.filter(
        (name) => !loadedAttribNames.includes(name) && !requested.current.has(`${id}:${name}`),
      )
      if (!missing.length) continue
      const key = missing.join(',')
      const group = groups.get(key) || { names: missing, ids: new Set<string>() }
      group.ids.add(id)
      groups.set(key, group)
    }

    for (const group of groups.values()) {
      const ids = [...group.ids]
      for (let i = 0; i < ids.length; i += chunkSize) {
        const chunk = ids.slice(i, i + chunkSize)
        const keys = chunk.flatMap((id) => group.names.map((name) => `${id}:${name}`))
        keys.forEach((key) => requested.current.add(key))
        loadRef
          .current(chunk, group.names)
          .then((values) => applyRef.current(values, chunk, group.names))
          .catch((error) => console.error('Failed to load the attributes of a new column', error))
          .finally(() => keys.forEach((key) => requested.current.delete(key)))
      }
    }
  }, [entities, names, skip, chunkSize])
}
