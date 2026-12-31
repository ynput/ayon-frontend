import { useEffect, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import { getRequestErrorString } from '@shared/util/errorHandling'
import type { LoadedAttribNames } from '@shared/containers/ProjectTreeTable/utils/attribNames'

export type AttribValuesById = Map<string, Record<string, any>>

type BackfillEntity = { id: string; loadedAttribNames?: LoadedAttribNames }

type UseAttribBackfillProps = {
  // the loaded entities of one type (memoized), of the query the table shows now
  entities: readonly BackfillEntity[]
  // the attribute names the table shows now (memoized)
  names: readonly string[]
  // loads the names for the ids: the values of the entities the server returned, by id,
  // without empty values
  load: (ids: string[], names: string[]) => Promise<AttribValuesById>
  // patches the caches with the returned values (only the names each entity still misses)
  apply: (values: AttribValuesById, names: string[]) => void
  // called once the last retry failed, a toast by default
  onError?: (error: unknown) => void
  // what the ids belong to, e.g. the list of list items: a new scope starts over
  scope?: string
  skip?: boolean
  chunkSize?: number
}

const RETRY_DELAYS = [1000, 4000] // ms before the 2nd and 3rd attempt

const showBackfillError = (error: unknown) =>
  toast.error(`Couldn't load the values of the shown columns: ${getRequestErrorString(error)}`)

/**
 * Fills in a column for the rows loaded before it was shown.
 *
 * The table queries load only the attributes of the shown columns, and the names are kept
 * out of their cache keys: showing a column doesn't refetch every loaded page. New pages load
 * the new names. The rows loaded before, whose `loadedAttribNames` miss a name, get it here
 * with one query per chunk of ids. Hiding a column does nothing.
 *
 * Ids the server doesn't return (deleted, not accessible) and requests that failed three
 * times are not asked for again until the names or the scope change.
 */
export const useAttribBackfill = ({
  entities,
  names,
  load,
  apply,
  onError,
  scope = '',
  skip,
  chunkSize = 500,
}: UseAttribBackfillProps) => {
  // `${id}:${name}` being loaded, or given up on (not returned, or failed three times)
  const requested = useRef(new Set<string>())
  const givenUp = useRef(new Set<string>())
  const attempts = useRef(new Map<string, number>())
  const [retryTick, setRetryTick] = useState(0)
  const loadRef = useRef({ load, apply, onError })
  loadRef.current = { load, apply, onError }

  const namesKey = names.join(',')
  useEffect(() => {
    givenUp.current.clear()
    attempts.current.clear()
  }, [namesKey, scope])

  useEffect(() => {
    if (skip || !names.length) return
    let active = true

    // the ids missing the same names are loaded together
    const groups = new Map<string, { names: string[]; ids: Set<string> }>()
    for (const { id, loadedAttribNames } of entities) {
      if (!loadedAttribNames) continue
      const missing = names.filter((name) => {
        const key = `${id}:${name}`
        return (
          !loadedAttribNames.includes(name) &&
          !requested.current.has(key) &&
          !givenUp.current.has(key)
        )
      })
      if (!missing.length) continue
      const groupKey = missing.join(',')
      const group = groups.get(groupKey) || { names: missing, ids: new Set<string>() }
      group.ids.add(id)
      groups.set(groupKey, group)
    }

    for (const group of groups.values()) {
      const ids = [...group.ids]
      for (let i = 0; i < ids.length; i += chunkSize) {
        const chunk = ids.slice(i, i + chunkSize)
        const keysOf = (chunkIds: string[]) =>
          chunkIds.flatMap((id) => group.names.map((name) => `${id}:${name}`))
        const keys = keysOf(chunk)
        keys.forEach((key) => requested.current.add(key))
        loadRef.current
          .load(chunk, group.names)
          .then((values) => {
            keys.forEach((key) => attempts.current.delete(key))
            // not returned: no use asking again for these names
            keysOf(chunk.filter((id) => !values.has(id))).forEach((key) => givenUp.current.add(key))
            if (values.size) loadRef.current.apply(values, group.names)
          })
          .catch((error) => {
            // RTK Query's base client logs the failure
            // attempts per id and name: a retry may group the ids differently
            const attempt = Math.max(
              ...keys.map((key) => {
                const count = (attempts.current.get(key) || 0) + 1
                attempts.current.set(key, count)
                return count
              }),
            )
            if (attempt <= RETRY_DELAYS.length) {
              setTimeout(
                () => active && setRetryTick((tick) => tick + 1),
                RETRY_DELAYS[attempt - 1],
              )
            } else {
              keys.forEach((key) => givenUp.current.add(key))
              const { onError = showBackfillError } = loadRef.current
              onError(error)
            }
          })
          .finally(() => keys.forEach((key) => requested.current.delete(key)))
      }
    }

    return () => {
      active = false
    }
  }, [entities, names, skip, chunkSize, scope, retryTick])
}
