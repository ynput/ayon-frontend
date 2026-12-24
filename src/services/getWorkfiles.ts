import api, { parseAllAttribs, type WorkfileModel } from '@shared/api'

export interface Workfile {
  id: string
  taskId: string
  name: string
  path: string
  createdAt: string
  updatedAt: string
  createdBy?: string
  updatedBy?: string
  status: string
  tags: string[]
  attrib: Record<string, unknown>
}

interface GetWorkfilesResponse {
  data: {
    project: { workfiles: { edges: { node: Omit<Workfile, 'attrib'> & { allAttrib: string } }[] } }
  }
}

const WORKFILES_QUERY = `
query WorkfilesByTask($projectName: String!, $taskIds: [String!]!) {
  project(name: $projectName) {
    workfiles(taskIds:$taskIds, first: 1000) {
      edges {
        node {
          id
          taskId
          name
          path
          createdAt
          updatedAt
          createdBy
          updatedBy
          status
          tags
          allAttrib
        }
      }
    }
  }
}
`

// get workfile by id api
// `/api/projects/${projectName}/workfiles/${workfileId}`

const getWorkfiles = api.injectEndpoints({
  endpoints: (build) => ({
    getWorkfileList: build.query<Workfile[], { projectName: string | null; taskIds: string[] }>({
      query: ({ projectName, taskIds }) => ({
        url: '/graphql',
        method: 'POST',
        body: {
          query: WORKFILES_QUERY,
          variables: { projectName, taskIds },
        },
      }),
      transformResponse: (response: GetWorkfilesResponse) =>
        response.data.project.workfiles.edges.map(({ node: { allAttrib, ...workfile } }) => ({
          ...workfile,
          attrib: parseAllAttribs(allAttrib),
        })),
      providesTags: () => [{ type: 'workfile', id: 'LIST' }],
    }),
    getWorkfileById: build.query<WorkfileModel, { projectName: string; id: string }>({
      query: ({ projectName, id }) => ({
        url: `/api/projects/${projectName}/workfiles/${id}`,
      }),
      providesTags: (_result, _error, { id }) => [{ type: 'workfile', id }],
    }),
  }),
  overrideExisting: true,
})

export const { useGetWorkfileListQuery, useGetWorkfileByIdQuery } = getWorkfiles
export default getWorkfiles
