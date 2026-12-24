import { useMemo, useRef } from 'react'
import { isEqual } from 'lodash'
import { skipToken } from '@reduxjs/toolkit/query'
import { useGetUsersByNamesQuery } from '@shared/api'
import type { SettingsUser } from '../UsersSettings.types'

/**
 * The selected users. The ones the table has not loaded (picked by the url, or no longer matching
 * the filter) come from the server.
 */
export const useSelectedUsers = (
  selectedNames: string[],
  loadedUsers: SettingsUser[],
  selfName: string,
) => {
  const loaded = useMemo(() => new Map(loadedUsers.map((user) => [user.name, user])), [loadedUsers])
  const missing = useMemo(
    () => selectedNames.filter((name) => !loaded.has(name)).sort(),
    [selectedNames, loaded],
  )
  const { currentData, isFetching, isError } = useGetUsersByNamesQuery(
    missing.length ? { names: missing, selfName } : skipToken,
  )

  // the same array while nothing about the users changes: the details panel rebuilds its form,
  // dropping unsaved changes, whenever it gets another one
  const lastRef = useRef<SettingsUser[]>([])
  const users = useMemo(() => {
    const fetched = new Map(currentData?.map((user) => [user.name, user]))
    // a user the filter has just taken out of the table stays as it was until it is fetched
    const isPending = !currentData && !isError
    const last = new Map(isPending ? lastRef.current.map((user) => [user.name, user]) : [])
    const next = selectedNames.flatMap(
      (name) => loaded.get(name) ?? fetched.get(name) ?? last.get(name) ?? [],
    )
    if (!isEqual(next, lastRef.current)) lastRef.current = next
    return lastRef.current
  }, [selectedNames, loaded, currentData, isError])

  return { selectedUserList: users, isFetchingSelected: isFetching }
}
