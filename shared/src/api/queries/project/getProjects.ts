import {
  gqlApi,
  type GetProjectsQuery,
  type GetProjectsQueryVariables,
  type ProjectFragmentFragment,
} from '@shared/api/generated'
import type {
  DefinitionsFromApi,
  OverrideResultType,
  TagTypesFromApi,
} from '@reduxjs/toolkit/query'
import { parseJSONField } from '../overview/parseJSONField'
import { normalizeQueryError } from '@shared/api/base/queryError'

type TagTypes = TagTypesFromApi<typeof gqlApi>

export type Project = ProjectFragmentFragment & { attrib: Record<string, any> }
export type GetProjectsResult = {
  projects: Project[]
  pageInfo: GetProjectsQuery['projects']['pageInfo']
}

type GQLDefinitions = DefinitionsFromApi<typeof gqlApi>
// update the definitions to include the new types
type GQLUpdatedDefinitions = Omit<GQLDefinitions, 'GetProjects'> & {
  GetProjects: OverrideResultType<GQLDefinitions['GetProjects'], GetProjectsResult>
}
// keep high until ayon-backend#1109: a page shortened by access filtering looks like the last page
export const PROJECTS_PER_PAGE = 2000

// enhance graphql - used only for the infinite query below
const enhancedGraphql = gqlApi.enhanceEndpoints<TagTypes, GQLUpdatedDefinitions>({
  endpoints: {
    GetProjects: {
      transformResponse: (res: GetProjectsQuery): GetProjectsResult => ({
        projects: res.projects.edges.map((edge) => ({
          ...edge.node,
          attrib: parseJSONField(edge.node.allAttrib),
        })),
        pageInfo: res.projects.pageInfo,
      }),
    },
  },
})

type ProjectsPageParam = { cursor: string; first?: number }

export const getProjectsGraphql = enhancedGraphql.injectEndpoints({
  endpoints: (build) => ({
    getProjectsInfinite: build.infiniteQuery<
      GetProjectsResult,
      Omit<GetProjectsQueryVariables, 'first' | 'after'>,
      ProjectsPageParam
    >({
      infiniteQueryOptions: {
        initialPageParam: { cursor: '', first: PROJECTS_PER_PAGE },
        getNextPageParam: (lastPage) => {
          const { pageInfo } = lastPage
          if (!pageInfo.hasNextPage || !pageInfo.endCursor) return undefined
          return {
            cursor: pageInfo.endCursor,
            first: PROJECTS_PER_PAGE,
          }
        },
      },
      queryFn: async ({ queryArg, pageParam }, api) => {
        try {
          const queryParams: GetProjectsQueryVariables = {
            ...queryArg,
            after: pageParam?.cursor || undefined,
            first: pageParam?.first,
          }

          const result = await api.dispatch(
            enhancedGraphql.endpoints.GetProjects.initiate(queryParams, { forceRefetch: true }),
          )

          if (result.error) throw result.error

          return {
            data: result.data || {
              projects: [],
              pageInfo: {
                hasNextPage: false,
                endCursor: null,
                startCursor: null,
                hasPreviousPage: false,
              },
            },
          }
        } catch (e: any) {
          console.error('Error in getProjectsInfinite queryFn:', e)
          return { error: normalizeQueryError(e) }
        }
      },
      providesTags: (result) => {
        const projects = result?.pages.flatMap((page) => page.projects) || []
        return [
          { type: 'project', id: 'LIST' },
          ...projects.map((project) => ({ type: 'project' as const, id: project.name })),
        ]
      },
    }),
  }),
  overrideExisting: true,
})

export const { useGetProjectsInfiniteInfiniteQuery } = getProjectsGraphql
