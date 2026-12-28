import { teamsApi, type GetTeamsApiResponse } from '@shared/api/generated'
import { USERS_ENUM_TAGS } from '../enums'

const TEAM_LIST_TAG = { type: 'team' as const, id: 'LIST' }

const enhancedTeamsApi = teamsApi.enhanceEndpoints({
  endpoints: {
    getTeams: {
      providesTags: (result) =>
        result
          ? [TEAM_LIST_TAG, ...result.map((team) => ({ type: 'team' as const, id: team.name }))]
          : [TEAM_LIST_TAG],
    },
    updateTeams: {
      invalidatesTags: [TEAM_LIST_TAG, ...USERS_ENUM_TAGS],
    },
    saveTeam: {
      invalidatesTags: (_result, _error, { teamName }) => [
        TEAM_LIST_TAG,
        { type: 'team', id: teamName },
        ...USERS_ENUM_TAGS,
      ],
    },
    deleteTeam: {
      invalidatesTags: (_result, _error, { teamName }) => [
        TEAM_LIST_TAG,
        { type: 'team', id: teamName },
        ...USERS_ENUM_TAGS,
      ],
    },
    saveTeamMember: {
      invalidatesTags: (_result, _error, { teamName }) => [
        TEAM_LIST_TAG,
        { type: 'team', id: teamName },
        ...USERS_ENUM_TAGS,
      ],
    },
    deleteTeamMember: {
      invalidatesTags: (_result, _error, { teamName }) => [
        TEAM_LIST_TAG,
        { type: 'team', id: teamName },
        ...USERS_ENUM_TAGS,
      ],
    },
  },
})

const injectedTeamsApi = enhancedTeamsApi.injectEndpoints({
  endpoints: (build) => ({
    // the teams of several projects, with their members, by project
    getProjectsTeams: build.query<Record<string, GetTeamsApiResponse>, { projects: string[] }>({
      async queryFn({ projects }, _api, _extraOptions, baseQuery) {
        const results = await Promise.all(
          projects.map((project) => baseQuery(`/api/projects/${project}/teams?show_members=true`)),
        )
        const error = results.find((result) => result.error)?.error
        if (error) return { error }
        return {
          data: Object.fromEntries(
            projects.map((project, i) => [project, results[i].data as GetTeamsApiResponse]),
          ),
        }
      },
      providesTags: [TEAM_LIST_TAG],
    }),
  }),
  overrideExisting: true,
})

export const {
  useGetTeamsQuery,
  useGetProjectsTeamsQuery,
  useUpdateTeamsMutation,
  useSaveTeamMutation,
  useDeleteTeamMutation,
  useSaveTeamMemberMutation,
  useDeleteTeamMemberMutation,
} = injectedTeamsApi
export { injectedTeamsApi as teamsQueries }
