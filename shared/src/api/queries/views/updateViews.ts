import type { GetWorkingViewApiResponse, ViewListItemModel } from '@shared/api/generated'
import { getScopeTag, getViewsApi } from './getViews'
import { v4 as uuidv4 } from 'uuid'

const updateViewsApi = getViewsApi.enhanceEndpoints({
  endpoints: {
    createView: {
      onQueryStarted: async (arg, { dispatch, queryFulfilled, getState }) => {
        const payload = arg.genericViewPostModel
        const state = getState()
        // @ts-expect-error - user is not typed in the state
        const user = state.user?.name

        // Optimistically update the view list
        const patch = dispatch(
          getViewsApi.util.updateQueryData(
            'listViews',
            { viewType: arg.viewType, projectName: arg.projectName },
            (draft) => {
              const newView: ViewListItemModel = {
                ...payload,
                working: payload.working || false,
                scope: arg.projectName ? 'project' : 'studio',
                visibility: 'private',
                position: draft.length + 1, // Add to the end of the list
                owner: user,
                accessLevel: 30,
              }
              if (payload.working) {
                // For working views, find and replace the existing working view
                const existingWorkingIndex = draft.findIndex((view) => view.working === true)
                if (existingWorkingIndex !== -1) {
                  // Keep the existing ID but update all other properties
                  const existingId = draft[existingWorkingIndex].id
                  draft[existingWorkingIndex] = { ...newView, id: existingId }
                } else {
                  // No existing working view, add the new one
                  draft.push(newView)
                }
              } else {
                // For non-working views, add to the list as usual
                draft.push(newView)
              }

              // finally sort the view by position and then by label
              draft.sort((a, b) => {
                if (a.position !== b.position) {
                  return a.position - b.position
                }
                return a.label.localeCompare(b.label)
              })
            },
          ),
        )

        // Also update the getWorkingView cache if this is a working view
        let workingViewPatch
        if (payload.working) {
          workingViewPatch = dispatch(
            getViewsApi.util.updateQueryData(
              'getWorkingView',
              { viewType: arg.viewType, projectName: arg.projectName },
              (draft) => {
                // Preserve the existing ID if there's already a working view
                const existingId = draft?.id
                const updatedWorkingView = {
                  ...payload,
                  working: true,
                  scope: arg.projectName ? 'project' : 'studio',
                  visibility: 'private',
                  owner: user,
                  ...(existingId && { id: existingId }), // Keep existing ID if it exists
                }
                // Update the working view cache with the new view data
                Object.assign(draft, updatedWorkingView)
              },
            ),
          )

          // The first working view has no cache to update. Without it, a change made before the
          // refetch starts from empty settings and drops the ones just saved.
          const queryArg = { viewType: arg.viewType, projectName: arg.projectName }
          if (!getViewsApi.endpoints.getWorkingView.select(queryArg)(state)?.data) {
            const value = {
              ...payload,
              working: true,
              scope: arg.projectName ? 'project' : 'studio',
              visibility: 'private',
              position: 0,
              owner: user,
              accessLevel: 30,
            } as GetWorkingViewApiResponse
            dispatch(
              getViewsApi.util.upsertQueryEntries([
                { endpointName: 'getWorkingView', arg: queryArg, value },
              ]),
            )
          }
        }

        let baseViewPatch

        if (payload.label === '__base__') {
          const newBaseView = {
            id: uuidv4(),
            ...payload,
            working: false,
            scope: arg.projectName ? 'project' : 'studio',
            visibility: 'private',
            owner: user,
            accessLevel: 30,
            position: 0,
          }

          baseViewPatch = dispatch(
            getViewsApi.util.updateQueryData(
              'getBaseView',
              { viewType: arg.viewType, projectName: arg.projectName },
              (draft) => {
                if (draft) {
                  Object.assign(draft, newBaseView)
                }
              },
            ),
          )

          // If the cache wasn't updated (because it didn't exist), upsert it
          if (!baseViewPatch?.patches?.length) {
            dispatch(
              getViewsApi.util.upsertQueryData(
                'getBaseView',
                { viewType: arg.viewType, projectName: arg.projectName },
                newBaseView as any,
              ),
            )
          }
        }

        try {
          await queryFulfilled
        } catch (error) {
          patch.undo()
          if (workingViewPatch) workingViewPatch.undo()
          if (baseViewPatch) baseViewPatch.undo()
        }
      },
      // updates the view list cache for a specific view type and project
      invalidatesTags: (_r, _e, { viewType, projectName, genericViewPostModel }) => [
        { type: 'view', id: genericViewPostModel.id },
        getScopeTag(viewType, projectName),
      ],
    },
    updateView: {
      onQueryStarted: async (arg, { dispatch, queryFulfilled }) => {
        const { viewId, genericViewPatchModel: payload, viewType, projectName } = arg

        const patches: any[] = []

        // 1. Update listViews
        patches.push(
          dispatch(
            getViewsApi.util.updateQueryData('listViews', { viewType, projectName }, (draft) => {
              const view = draft.find((v) => v.id === viewId)
              if (view) {
                Object.assign(view, payload)
              }
            }),
          ),
        )

        // 2. Update getWorkingView
        patches.push(
          dispatch(
            getViewsApi.util.updateQueryData(
              'getWorkingView',
              { viewType, projectName },
              (draft) => {
                if (draft?.id === viewId) {
                  Object.assign(draft, payload)
                }
              },
            ),
          ),
        )

        // 3. Update getDefaultView
        patches.push(
          dispatch(
            getViewsApi.util.updateQueryData(
              'getDefaultView',
              { viewType, projectName },
              (draft) => {
                if (draft?.id === viewId) {
                  Object.assign(draft, payload)
                }
              },
            ),
          ),
        )

        // 4. Update getView
        patches.push(
          dispatch(
            getViewsApi.util.updateQueryData(
              'getView',
              { viewType, viewId, projectName },
              (draft) => {
                if (draft) {
                  Object.assign(draft, payload)
                }
              },
            ),
          ),
        )

        try {
          await queryFulfilled
        } catch (error) {
          patches.forEach((patch) => patch.undo())
        }
      },
      invalidatesTags: (
        _r,
        _e,
        { viewType, projectName, viewId, genericViewPatchModel: payload },
      ) => {
        const tags: any[] = []

        // Only invalidate when metadata fields (label, owner, etc.) change.
        // For settings-only updates the optimistic cache patches are sufficient —
        // emitting the view ID tag here would trigger a background refetch that races
        // with any other in-flight rapid mutations and temporarily reverts the cache
        // to a stale server response, causing a visible "previous view" flicker.
        const metadataFields = [
          'label',
          'owner',
          'position',
          'visibility',
          'scope',
          'accessLevel',
          'working',
        ]
        const hasMetadataChanges = Object.keys(payload).some((key) => metadataFields.includes(key))

        if (hasMetadataChanges) {
          tags.push({ type: 'view', id: viewId })
          tags.push(getScopeTag(viewType, projectName))
        }

        return tags
      },
    },
    deleteView: {
      onQueryStarted: async (arg, { dispatch, queryFulfilled, getState }) => {
        const { viewId, projectName, viewType } = arg
        const state = getState()

        // Optimistically remove the view from the list
        const patches: any[] = []

        patches.push(
          dispatch(
            getViewsApi.util.updateQueryData('listViews', { viewType, projectName }, (draft) => {
              return draft.filter((view) => view.id !== viewId)
            }),
          ),
        )

        // Check both project and studio level for base and default views
        const scopesToCheck = [
          { projectName },
          { projectName: undefined }, // studio level
        ]
        const queriesToCheck = ['getBaseView', 'getDefaultView'] as const

        for (const scope of scopesToCheck) {
          for (const queryName of queriesToCheck) {
            const currentView = getViewsApi.endpoints[queryName].select({
              viewType,
              projectName: scope.projectName,
            })(state)

            if (currentView?.isSuccess && currentView.data?.id === viewId) {
              patches.push(
                dispatch(
                  getViewsApi.util.updateQueryData(
                    queryName,
                    { viewType, projectName: scope.projectName },
                    () => null as any,
                  ),
                ),
              )
            }
          }
        }

        try {
          await queryFulfilled
        } catch (error) {
          // If the query failed, roll back all optimistic updates
          patches.forEach((patch) => patch.undo())
        }
      },
      // updates the view list cache for a specific view type and project
      invalidatesTags: (_r, _e, { viewType, projectName, viewId }) => [
        { type: 'view', id: viewId },
        getScopeTag(viewType, projectName),
        getScopeTag(viewType, undefined),
      ],
    },
    setDefaultView: {
      onQueryStarted: async (arg, { dispatch, queryFulfilled, getState }) => {
        const { setDefaultViewRequestModel, projectName, viewType } = arg
        const { viewId } = setDefaultViewRequestModel
        const state = getState()
        // get current state of default view
        const currentDefaultView = getViewsApi.endpoints.getDefaultView.select({
          viewType,
          projectName,
        })(state)

        // check if there is even a cache for the default view
        if (currentDefaultView?.isSuccess && currentDefaultView.data?.id) {
          // Optimistically update the default view
          const patch = dispatch(
            getViewsApi.util.updateQueryData(
              'getDefaultView',
              { viewType, projectName },
              (draft) => {
                if (draft) {
                  // Try to find the view in the listViews cache
                  const listViewData = getViewsApi.endpoints.listViews.select({
                    viewType,
                    projectName,
                  })(state)
                  const view = listViewData?.data?.find((v) => v.id === viewId)

                  if (view) {
                    // If the view is found in the listViews cache, update the getDefaultView cache with the full view data
                    Object.assign(draft, view)
                  } else {
                    // If the view is not found, only update the ID
                    draft.id = viewId
                  }
                }
              },
            ),
          )

          try {
            await queryFulfilled
          } catch (error) {
            // If the query failed, we need to roll back the optimistic update
            patch.undo()
          }
        } else {
          // The first default view has no cache to update: add the working view, when that is the one.
          // Any other view is handled by the invalidation below.
          const queryArg = { viewType, projectName }
          const workingView = getViewsApi.endpoints.getWorkingView.select(queryArg)(state)?.data
          if (workingView?.id === viewId) {
            dispatch(
              getViewsApi.util.upsertQueryEntries([
                { endpointName: 'getDefaultView', arg: queryArg, value: workingView },
              ]),
            )
          }
        }
      },
      // updates the default view cache for a specific view type and project
      invalidatesTags: (_r, _e, { viewType, projectName, setDefaultViewRequestModel }) => [
        { type: 'view', id: setDefaultViewRequestModel.viewId },
        getScopeTag(viewType, projectName),
      ],
    },
  },
})

// A view's PATCH carries all of its settings, so the last one to reach the server wins. Two quick
// changes (e.g. a second sort key) could arrive out of order and save the older settings, or before
// the view is created, so one view's requests are sent one at a time. The optimistic cache update
// above still happens at once.
const pendingViewRequests = new Map<string, Promise<unknown>>()

// The settings each view was last saved with. A view that is fetched while they are being saved can
// come back without them, and would undo the change in the cache.
interface SettingsWrite {
  settings: unknown
  finishedAt?: number
}
const settingsWrites = new Map<string, SettingsWrite>()
// orders the requests: a time could be the same for two of them
let requestCount = 0
const queueByView = <Arg, Request>(
  definition: { query?: (arg: Arg) => Request },
  getViewId: (arg: Arg) => string | undefined,
  getSettings: (arg: Arg) => unknown,
) => {
  const { query } = definition
  if (!query) return
  const queryFn = (
    arg: Arg,
    _api: unknown,
    _extraOptions: unknown,
    baseQuery: (args: Request) => Promise<unknown>,
  ) => {
    const viewId = getViewId(arg)
    const send = () => baseQuery(query(arg))
    if (!viewId) return send()
    const request = (pendingViewRequests.get(viewId) ?? Promise.resolve()).then(send, send)
    pendingViewRequests.set(viewId, request)
    const settings = getSettings(arg)
    if (settings) {
      const write: SettingsWrite = { settings }
      settingsWrites.set(viewId, write)
      request.then((result) => {
        write.finishedAt = ++requestCount
        // not saved: the server's settings are the right ones
        const failed = !!(result as { error?: unknown }).error
        if (failed && settingsWrites.get(viewId) === write) settingsWrites.delete(viewId)
      })
    }
    const clear = () => {
      if (pendingViewRequests.get(viewId) === request) pendingViewRequests.delete(viewId)
    }
    request.then(clear, clear)
    return request
  }
  // RTK runs queryFn when the endpoint has no query
  Object.assign(definition, { query: undefined, queryFn })
}
// A fetched view with the settings that were saved after the fetch started
const withLatestSettings = <Arg, Request>(definition: { query?: (arg: Arg) => Request }) => {
  const { query } = definition
  if (!query) return
  const queryFn = async (
    arg: Arg,
    _api: unknown,
    _extraOptions: unknown,
    baseQuery: (args: Request) => Promise<{ data?: unknown }>,
  ) => {
    const startedAt = ++requestCount
    const result = await baseQuery(query(arg))
    const view = result.data as { id?: string } | null | undefined
    const write = view?.id ? settingsWrites.get(view.id) : undefined
    if (!write || (write.finishedAt && write.finishedAt < startedAt)) return result
    return { ...result, data: { ...view, settings: write.settings } }
  }
  Object.assign(definition, { query: undefined, queryFn })
}
updateViewsApi.enhanceEndpoints({
  endpoints: {
    createView: (definition) =>
      queueByView(
        definition,
        (arg) => arg.genericViewPostModel.id,
        (arg) => arg.genericViewPostModel.settings,
      ),
    updateView: (definition) =>
      queueByView(
        definition,
        (arg) => arg.viewId,
        (arg) => arg.genericViewPatchModel.settings,
      ),
    getWorkingView: (definition) => withLatestSettings(definition),
    getDefaultView: (definition) => withLatestSettings(definition),
  },
})

export const {
  useCreateViewMutation,
  useUpdateViewMutation,
  useDeleteViewMutation,
  useSetDefaultViewMutation,
} = updateViewsApi
export { updateViewsApi as viewsQueries }
