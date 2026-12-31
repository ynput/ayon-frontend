import { actionsApi } from '@shared/api/generated'
import type {
  ConfigureActionApiArg,
  ConfigureActionApiResponse,
  ListAvailableActionsForContextApiArg,
  ListAvailableActionsForContextApiResponse,
} from '@shared/api/generated'
import { normalizeQueryError } from '@shared/api/base/queryError'

const enhancedApi = actionsApi.enhanceEndpoints({
  endpoints: {
    executeAction: {},
    listAvailableActionsForContext: {},
  },
})

const injectedActionsApi = enhancedApi.injectEndpoints({
  endpoints: (build) => ({
    getActionsFromContext: build.query<
      ListAvailableActionsForContextApiResponse,
      ListAvailableActionsForContextApiArg
    >({
      queryFn: async (args, { dispatch }) => {
        // get the data from the rest actionsApi
        const res = await dispatch(
          // untracked: this query has the result, a tracked mutation would keep a copy for good
          actionsApi.endpoints.listAvailableActionsForContext.initiate(args, { track: false }),
        )

        if (res.error) {
          return { error: normalizeQueryError(res.error) }
        }

        return { data: res.data }
      },
      providesTags: (result, _error, args) => {
        const baseTags = [{ type: 'actions', id: 'LIST' }]
        const argsTags = args.actionContext.entityIds?.map((id) => ({ type: 'actions', id })) || []
        const actionTags =
          result?.actions?.map((action) => ({ type: 'actions', id: action.identifier })) || []
        return [...baseTags, ...argsTags, ...actionTags]
      },
    }),

    // Action configuration

    getActionConfig: build.query<ConfigureActionApiResponse, ConfigureActionApiArg>({
      queryFn: async (args, { dispatch }) => {
        // get the data from the rest actionsApi
        const res = await dispatch(actionsApi.endpoints.configureAction.initiate(args))
        if (res.error) {
          return { error: normalizeQueryError(res.error) }
        }
        return { data: res.data }
      },

      providesTags: [{ type: 'actionConfig', id: 'LIST' }],
    }),

    setActionConfig: build.mutation<ConfigureActionApiResponse, ConfigureActionApiArg>({
      queryFn: async (args, { dispatch }) => {
        // get the data from the rest actionsApi
        const res = await dispatch(actionsApi.endpoints.configureAction.initiate(args))
        if (res.error) {
          return { error: normalizeQueryError(res.error) }
        }
        return { data: res.data }
      },
      invalidatesTags: [{ type: 'actionConfig', id: 'LIST' }],
    }),

    // End of endpoints
  }),
})

export const {
  useGetActionsFromContextQuery,
  useLazyGetActionsFromContextQuery,
  useExecuteActionMutation,
  useGetActionConfigQuery,
  useSetActionConfigMutation,
} = injectedActionsApi
export { injectedActionsApi as actionsQueries }
