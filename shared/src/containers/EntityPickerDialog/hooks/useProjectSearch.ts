import { useMemo, useState } from 'react'
import { debounce } from 'lodash'
import {
  PROJECT_SEARCH_ENTITY_TYPES,
  PROJECT_SEARCH_MIN_VERSION,
  useGetProjectSearchQuery,
  type SearchEntityLink,
} from '@shared/api'
import { usePowerpack } from '@shared/context'
import { useGetBundleAddon } from '@shared/hooks'
import { getRequestErrorString } from '@shared/util'
import type { PickerEntityType } from '../EntityPickerDialog'

const EMPTY: SearchEntityLink[] = []

interface UseProjectSearchProps {
  projectName: string
  entityType: PickerEntityType
  reviewablesOnly?: boolean // versions only, filtered by the server before the limit
  onClear?: () => void // the query was cleared while results were shown
}

// The Power Pack project search, when the licence, addon version and entity type allow it
export const useProjectSearch = ({
  projectName,
  entityType,
  reviewablesOnly,
  onClear,
}: UseProjectSearchProps) => {
  const { powerLicense } = usePowerpack()
  const { getBundleAddonVersion } = useGetBundleAddon()
  // the server's version: the REST route needs it, not a dev override's
  const addonVersion = getBundleAddonVersion('powerpack', {
    minVersion: PROJECT_SEARCH_MIN_VERSION,
  })
  const enabled =
    !!powerLicense && !!addonVersion && PROJECT_SEARCH_ENTITY_TYPES.includes(entityType)

  const [query, setQueryValue] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const debouncedSetQuery = useMemo(() => debounce(setDebouncedQuery, 300), [])
  const isActive = enabled && !!debouncedQuery

  const setQuery = (value: string) => {
    setQueryValue(value)
    const trimmed = value.trim()
    if (trimmed) return debouncedSetQuery(trimmed)
    // clearing applies at once
    debouncedSetQuery.cancel()
    setDebouncedQuery('')
    if (isActive) onClear?.()
  }

  // currentData: nothing left over from an earlier query, or once the query is cleared
  const { currentData, isFetching, error } = useGetProjectSearchQuery(
    {
      projectName,
      addonVersion: addonVersion || '',
      q: debouncedQuery,
      entityTypes: [entityType],
      reviewablesOnly: reviewablesOnly && entityType === 'version',
    },
    { skip: !isActive },
  )

  return {
    enabled,
    query,
    setQuery,
    isActive,
    data: currentData ?? EMPTY,
    isLoading: isFetching,
    error: error ? getRequestErrorString(error) : undefined,
  }
}
