import api from '@shared/api/base'
import {
  GetInboxHasUnreadDocument,
  type GetInboxHasUnreadQuery,
} from '@shared/api/generated/graphql'
import { createRealtimeBatcher, PubSub } from '@shared/util'

// The dot on the header's inbox button and the favicon. Its own endpoint, not the generated
// GetInboxHasUnread: every page shows it, and that one comes with all other GraphQL queries.
const inboxHasUnreadApi = api.injectEndpoints({
  endpoints: (build) => ({
    getInboxHasUnread: build.query<boolean, void>({
      query: () => ({ document: GetInboxHasUnreadDocument.toString(), variables: {} }),
      transformResponse: (res: GetInboxHasUnreadQuery) => !!res.inbox.edges.length,
      providesTags: () => [{ type: 'inbox', id: 'hasUnread' }],
      async onCacheEntryAdded(
        _args,
        { updateCachedData, cacheDataLoaded, cacheEntryRemoved, dispatch },
      ) {
        let token
        const batcher = createRealtimeBatcher(
          (messages: { isImportant?: boolean }[]) => {
            if (messages.some(({ isImportant }) => isImportant)) {
              updateCachedData(() => true)
            }

            const importanceValues = [...new Set(messages.map(({ isImportant }) => isImportant))]
            dispatch(
              api.util.invalidateTags(
                importanceValues.flatMap((isImportant) => [
                  { type: 'inbox', id: `important=${isImportant}` },
                  { type: 'inbox', id: `count-${isImportant}` },
                ]),
              ),
            )
          },
          ({ isImportant }) => String(isImportant),
        )
        try {
          // wait for the initial query to resolve before proceeding
          await cacheDataLoaded

          const handlePubSub = (_topic: string, message: any) => {
            batcher.add({ isImportant: message?.summary?.isImportant })
          }

          // sub to websocket topic
          token = PubSub.subscribe('inbox.message', handlePubSub)
        } catch {
          // no-op in case `cacheEntryRemoved` resolves before `cacheDataLoaded`,
          // in which case `cacheDataLoaded` will throw
        }
        // cacheEntryRemoved will resolve when the cache subscription is no longer active
        await cacheEntryRemoved
        // perform cleanup steps once the `cacheEntryRemoved` promise resolves
        PubSub.unsubscribe(token)
        batcher.clear()
      },
    }),
  }),
})

export const { useGetInboxHasUnreadQuery } = inboxHasUnreadApi
