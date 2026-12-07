import { useMemo, useState } from 'react'
import { debounce } from 'lodash'
import {
  PROJECT_SEARCH_MIN_VERSION,
  isProjectSearchEntityType,
  useGetProjectSearchQuery,
  type SearchEntityLink,
} from '@shared/api'
import { usePowerpack, useProjectContext } from '@shared/context'
import { useGetBundleAddon } from '@shared/hooks'
import { getRequestErrorString } from '@shared/util'
import type { PickerEntityType } from '../EntityPickerDialog'
import { buildEntityPickerTableData, type EntityAnatomy } from '../util'

const EMPTY: SearchEntityLink[] = []

interface UseProjectSearchProps {
  projectName: string
  entityType: PickerEntityType
  reviewablesOnly?: boolean // versions only, filtered by the server before the limit
}

// The Power Pack project search, when the licence, addon version and entity type allow it
export const useProjectSearch = ({
  projectName,
  entityType,
  reviewablesOnly,
}: UseProjectSearchProps) => {
  const { powerLicense } = usePowerpack()
  const { getBundleAddonVersion } = useGetBundleAddon()
  // the server's version: the REST route needs it, not a dev override's
  const addonVersion = getBundleAddonVersion('powerpack', {
    minVersion: PROJECT_SEARCH_MIN_VERSION,
  })
  const searchType = isProjectSearchEntityType(entityType) ? entityType : undefined
  const enabled = !!powerLicense && !!addonVersion && !!searchType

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
  }

  // currentData: nothing left over from an earlier query, or once the query is cleared
  const { currentData, isFetching, error } = useGetProjectSearchQuery(
    {
      projectName,
      addonVersion: addonVersion || '',
      q: debouncedQuery,
      entityTypes: searchType ? [searchType] : [],
      reviewablesOnly: reviewablesOnly && entityType === 'version',
    },
    { skip: !isActive },
  )

  const data = currentData ?? EMPTY
  const project = useProjectContext()
  const table = useMemo(() => {
    const anatomies = {
      folder: project?.folderTypes,
      task: project?.taskTypes,
      product: project?.productTypes,
    }
    const anatomy = anatomies[entityType as keyof typeof anatomies] as EntityAnatomy[] | undefined
    return buildEntityPickerTableData(data, projectName, anatomy)
  }, [data, projectName, project, entityType])

  return {
    enabled,
    query,
    setQuery,
    isActive,
    data,
    table,
    isLoading: isFetching,
    error: error ? getRequestErrorString(error) : undefined,
  }
}
