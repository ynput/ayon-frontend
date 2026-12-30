import { toast } from 'react-toastify'
import { inboxApi } from '@shared/api/generated'
import type { ManageInboxItemApiArg, ManageInboxItemApiResponse } from '@shared/api/generated'
import type { ApiBaseQuery } from '@shared/api/base'
import { current } from '@reduxjs/toolkit'
import type { TypedUseMutation } from '@reduxjs/toolkit/query/react'
import { enhancedInboxGraphql, inboxInfiniteApi, type InboxInfiniteArgs } from './getInbox'
import { projectInboxApi, type ProjectInboxInfiniteArgs } from './getProjectInbox'
import type { InboxMessage, InboxPagesDraft } from './inboxTransform'
import { getRequestErrorString } from '@shared/util'

// add some extra types for the patching
export interface ManageInboxItemArgs extends ManageInboxItemApiArg {
  active: boolean
  important: boolean
  isActiveChange: boolean
  isRead: boolean
  // every message of the project, also those not loaded: `ids` is left out
  isAll?: boolean
  // clears read rows only - mirrors itemFilter.read on the request
  onlyRead?: boolean
}

// When reading a message, we need to update the unread count
const patchUnreadCount = (dispatch: any, count: number, important: boolean): { undo: () => void } =>
  dispatch(
    enhancedInboxGraphql.util.updateQueryData('GetInboxUnreadCount', { important }, (draft) =>
      Math.max(0, draft - count),
    ),
  )

const cacheArgsFor = (state: any, endpointName: string, matches: (args: any) => boolean): any[] =>
  Object.values(state?.[inboxApi.reducerPath]?.queries || {})
    .filter((entry: any) => entry?.endpointName === endpointName && matches(entry?.originalArgs))
    .map((entry: any) => entry.originalArgs)

// both inboxes are cached per filter combination, so the entries to patch can only be
// found by walking the cache - a hardcoded arg set no longer finds the live entry
const getProjectInboxArgs = (state: any, projectName?: string): ProjectInboxInfiniteArgs[] =>
  projectName
    ? cacheArgsFor(state, 'getProjectInboxInfinite', (args) => args?.projectName === projectName)
    : []

const getInboxArgs = (state: any, active?: boolean, important?: boolean | null): any[] =>
  cacheArgsFor(
    state,
    'getInboxInfinite',
    (args) => args?.active === active && args?.important === important,
  )

const enhancedRest = inboxApi.enhanceEndpoints({
  endpoints: {
    manageInboxItem: {
      async onQueryStarted(
        {
          active,
          important,
          isActiveChange,
          isRead,
          onlyRead,
          isAll,
          manageInboxItemRequest: { ids: requestedIds, status, projectName },
        }: ManageInboxItemArgs,
        { dispatch, getState, queryFulfilled },
      ) {
        const ids = requestedIds ?? []
        let newRead: boolean, newActive: boolean

        switch (status) {
          case 'read':
            newRead = true
            newActive = true
            break
          case 'unread':
            newRead = false
            newActive = true
            break
          case 'inactive':
            newActive = false
            newRead = true
            break
        }

        const movedMessages = new Map<string, any>()
        // referenceIds of the unread rows removed from any cache - drives the badge
        const clearedUnread = new Set<string>()

        let tagsToInvalidate = [{ type: 'inbox', id: 'hasUnread' }]

        const patches: { undo: () => void }[] = []

        // "all" is one project on the backend, so the cross-project cache must keep the rest
        const isChanged = isAll
          ? (m: InboxMessage) => m.projectName === projectName && (!onlyRead || m.read)
          : (m: InboxMessage) => ids.includes(m.referenceId)

        const removeLeaving =
          (onRemoved?: (m: InboxMessage) => void) => (draft: InboxPagesDraft) => {
            draft.pages.forEach((page) => {
              if (onRemoved) page.messages.filter(isChanged).forEach(onRemoved)
              page.messages = page.messages.filter((m) => !isChanged(m))
            })
          }

        const projectArgs = getProjectInboxArgs(getState(), projectName)
        const patchProjectInbox = (
          args: ProjectInboxInfiniteArgs,
          recipe: (draft: InboxPagesDraft) => void,
        ) => {
          patches.push(
            dispatch(projectInboxApi.util.updateQueryData('getProjectInboxInfinite', args, recipe)),
          )
        }

        // patches every cached variant of a tab (unread on and off)
        const patchInbox = (
          tab: { active?: boolean; important?: boolean | null },
          recipe: (draft: InboxPagesDraft) => void,
        ) =>
          getInboxArgs(getState(), tab.active, tab.important).forEach((args: InboxInfiniteArgs) =>
            patches.push(
              dispatch(inboxInfiniteApi.util.updateQueryData('getInboxInfinite', args, recipe)),
            ),
          )

        if (isActiveChange) {
          // this means we are changing the active (cleared) status of the message
          // if will be moving from one cache to another

          //   the cache to remove from (current tab). Each cached variant holds a different
          //   subset, so collect the union across them
          patchInbox(
            { active, important },
            removeLeaving((m) => {
              movedMessages.set(m.referenceId, current(m))
              if (!m.read) clearedUnread.add(m.referenceId)
            }),
          )

          //  now where do we add the cleared message
          if (active) {
            // when clearing a message
            // it will always go to the cleared tab (active=false) (important=null)
            const messagesPatch = [...movedMessages.values()].map((m) => ({
              ...m,
              active: false,
              read: true,
            }))

            //   the cache to add to (cleared/important/other tab)
            patchInbox({ active: !active, important: null }, (draft) => {
              // adding message to the new cache
              draft.pages[0]?.messages.unshift(...messagesPatch)
            })
          } else {
            // un-clearing a message
            // remove the message from the cleared tab cache
            patchInbox({ active: false, important: null }, removeLeaving())
            // we don't know if the message will go to important or other tab
            // so just invalidate all the tabs and unread counts
            tagsToInvalidate.push(
              ...[
                { type: 'inbox', id: `active=true/important=false` },
                { type: 'inbox', id: `active=true/important=true` },
                { type: 'inbox', id: 'unreadCount' }, //the counters
              ],
            )
          }

          // the tab they land in is cached per filter, so invalidate rather than guess
          projectArgs
            .filter((args) => args.active === active)
            .forEach((args) =>
              patchProjectInbox(
                args,
                removeLeaving((m) => {
                  if (!m.read) clearedUnread.add(m.referenceId)
                }),
              ),
            )
          if (projectName) {
            tagsToInvalidate.push({ type: 'inbox', id: `project=${projectName}/active=${!active}` })
          }
        } else {
          // only updating the read status of the message
          // not removed from an unread-filtered list: the clicked row would vanish under
          // the cursor
          const setReadStatus = (draft: InboxPagesDraft) => {
            for (const page of draft.pages) {
              for (const message of page.messages) {
                if (isChanged(message)) Object.assign(message, { read: newRead, active: newActive })
              }
            }
          }

          patchInbox({ active, important }, setReadStatus)
          projectArgs.forEach((args) => patchProjectInbox(args, setReadStatus))
        }

        // we need to update the unread count
        if (isActiveChange && status === 'inactive') {
          // clearing marks the rows read, so only the unread ones move the badge
          if (clearedUnread.size) {
            patches.push(patchUnreadCount(dispatch, clearedUnread.size, important))
          }
          // clearing all goes beyond what the cache held, so the exact figure must come from the server
          // clearing read rows only cannot move the badge, so it needs no refetch
          if (isAll && !onlyRead) tagsToInvalidate.push({ type: 'inbox', id: 'unreadCount' })
        } else if (isAll) {
          // goes beyond what the cache held too
          tagsToInvalidate.push({ type: 'inbox', id: 'unreadCount' })
        } else if (status === 'unread' && !isActiveChange) {
          // a message being marked as unread (in other or important)
          // so increase the unread count
          patches.push(patchUnreadCount(dispatch, -ids.length, important))
        } else if (status === 'read' && !isRead) {
          // invalidating the unread count
          patches.push(patchUnreadCount(dispatch, ids.length, important))
        }

        try {
          await queryFulfilled

          // invalidate tags AFTER the query is fulfilled
          if (tagsToInvalidate.length) {
            dispatch(inboxApi.util.invalidateTags(tagsToInvalidate))
          }
        } catch (error: any) {
          const message = `Error: ${getRequestErrorString(error)}`
          toast.error(message)
          patches.forEach((patch) => patch.undo())
        }
      },
    },
  },
})

// enhanceEndpoints can't change an endpoint's argument type
export const useManageInboxItemMutation =
  enhancedRest.useManageInboxItemMutation as unknown as TypedUseMutation<
    ManageInboxItemApiResponse,
    ManageInboxItemArgs,
    ApiBaseQuery
  >
export { enhancedRest as inboxQueries }
