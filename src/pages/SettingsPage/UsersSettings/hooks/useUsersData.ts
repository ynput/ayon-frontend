import { useMemo } from 'react'
import { skipToken } from '@reduxjs/toolkit/query'
import { useGetUsersPagesInfiniteQuery } from '@shared/api'
import type { UsersPageArgs } from '@shared/api'
import type { SettingsUser } from '../UsersSettings.types'

// stable fallback, so memos that depend on the users don't rerun every render while loading
const NO_USERS: SettingsUser[] = []

/** The users of the table: pages from the server, already filtered and sorted */
export const useUsersData = (args: UsersPageArgs, selfName: string, skip: boolean) => {
  // `data` keeps the last result while the one of a new filter loads, so the table isn't empty
  const {
    data,
    currentData,
    isLoading,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    error,
  } = useGetUsersPagesInfiniteQuery(skip ? skipToken : { ...args, selfName })

  const users = useMemo(() => {
    // the users of another filter must not pass for the result of one that failed
    if (!data || (error && !currentData)) return NO_USERS
    // a user can move to a later page while the pages load
    const byName = new Map(
      data.pages.flatMap((page) => page.users).map((user) => [user.name, user]),
    )
    return [...byName.values()]
  }, [data, currentData, error])

  return {
    users,
    isLoading: skip || isLoading,
    // the shown users are of the last filter or sort
    isStale: !!data && !currentData && isFetching,
    // the loaded users again (e.g. after an edit) or others, not the next page
    isRefetching: isFetching && !isFetchingNextPage,
    // after an error the table must not ask again by itself
    hasNextPage: hasNextPage && !error,
    isFetchingNextPage,
    fetchNextPage,
    error,
  }
}
