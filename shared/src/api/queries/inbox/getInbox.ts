import { gqlApi } from '@shared/api/generated'
import type { GetInboxUnreadCountQuery } from '@shared/api/generated'
import { TagTypesFromApi } from '@reduxjs/toolkit/query'
import {
  EMPTY_INBOX_PAGE,
  TransformedInboxMessages,
  transformInboxMessages,
} from './inboxTransform'
import { DefinitionsFromApi, OverrideResultType } from '@reduxjs/toolkit/query'
import { normalizeQueryError } from '@shared/api/base/queryError'

const INBOX_PAGE_SIZE = 100

export interface InboxInfiniteArgs {
  active: boolean
  important: boolean | null
  unread: boolean | null
}

type Definitions = DefinitionsFromApi<typeof gqlApi>
type TagTypes = TagTypesFromApi<typeof gqlApi>

type UpdatedDefinitions = Omit<Definitions, 'GetInboxUnreadCount'> & {
  GetInboxUnreadCount: OverrideResultType<Definitions['GetInboxUnreadCount'], number>
}

export const enhancedInboxGraphql = gqlApi.enhanceEndpoints<TagTypes, UpdatedDefinitions>({
  endpoints: {
    GetInboxUnreadCount: {
      transformResponse: (res: GetInboxUnreadCountQuery): number => res.inbox.edges.length,
      providesTags: (_res, _error, { important } = {}) => [
        { type: 'inbox', id: `count-${important}` },
        { type: 'inbox', id: 'unreadCount' },
      ],
    },
  },
})

export const inboxInfiniteApi = gqlApi.injectEndpoints({
  endpoints: (build) => ({
    getInboxInfinite: build.infiniteQuery<
      TransformedInboxMessages,
      InboxInfiniteArgs,
      { cursor: string }
    >({
      infiniteQueryOptions: {
        initialPageParam: { cursor: '' },
        getNextPageParam: (lastPage) => {
          const { hasPreviousPage, endCursor } = lastPage.pageInfo
          if (!hasPreviousPage || !endCursor) return undefined
          return { cursor: endCursor }
        },
      },
      queryFn: async ({ queryArg, pageParam }, api) => {
        try {
          const { active, important, unread } = queryArg
          // the infinite query owns the cache, so the page query itself keeps no subscriber
          const result = await api.dispatch(
            gqlApi.endpoints.GetInboxMessages.initiate(
              { last: INBOX_PAGE_SIZE, active, important, unread, cursor: pageParam?.cursor },
              { forceRefetch: true, subscribe: false },
            ),
          )

          // passed through as-is: rewrapping loses the resolver's `detail`
          if (result.error) return { error: normalizeQueryError(result.error) }

          const inbox = result.data?.inbox
          return {
            data: inbox
              ? transformInboxMessages(inbox, { important: important ?? false })
              : EMPTY_INBOX_PAGE,
          }
        } catch (e: any) {
          console.error('Error in getInboxInfinite queryFn:', e)
          return { error: normalizeQueryError(e) }
        }
      },
      keepUnusedDataFor: 30,
      providesTags: (_res, _error, { active, important }) => [
        { type: 'inbox', id: 'LIST' },
        { type: 'inbox', id: `important=${important}` },
        { type: 'inbox', id: `active=${active}/important=${important}` },
      ],
    }),
  }),
})

export const { useGetInboxUnreadCountQuery } = enhancedInboxGraphql
export const { useGetInboxInfiniteInfiniteQuery } = inboxInfiniteApi
