import { usersApi } from '@shared/api/generated'
import type { GetCurrentUserApiResponse, UserSessionModel } from '@shared/api/generated'
import type {
  DefinitionsFromApi,
  OverrideResultType,
  TagTypesFromApi,
} from '@reduxjs/toolkit/query'

interface GetCurrentUserResult extends GetCurrentUserApiResponse {
  uiExposureLevel: number
}

type Definitions = DefinitionsFromApi<typeof usersApi>
type TagTypes = TagTypesFromApi<typeof usersApi>
// update the definitions to include the new types
type UpdatedDefinitions = Omit<Definitions, 'getCurrentUser' | 'getUserSessions'> & {
  getCurrentUser: OverrideResultType<Definitions['getCurrentUser'], GetCurrentUserResult>
  getUserSessions: OverrideResultType<Definitions['getUserSessions'], UserSessionModel[]>
}

const enhancedApi = usersApi.enhanceEndpoints<TagTypes, UpdatedDefinitions>({
  endpoints: {
    getCurrentUser: {
      providesTags: [{ type: 'user', id: 'LIST' }],
    },
    getUser: {
      providesTags: (res) =>
        res ? [{ type: 'user', id: res.name }] : [{ type: 'user', id: 'LIST' }],
    },
    getUserSessions: {
      transformResponse: (res: any) => res?.sessions,
      providesTags: (_res, _g, { userName }) => [{ type: 'session', id: userName }],
    },
  },
})

export const { useGetUserSessionsQuery, useGetCurrentUserQuery, useGetUserQuery } = enhancedApi
