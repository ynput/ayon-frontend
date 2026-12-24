import { parseTasksList, type TaskGroup, type TaskNode } from '@/helpers/parseTasksList'
import api from '@shared/api'

interface GetTasksArg {
  projectName: string | null
  folderIds: string[]
  userName: string
}

interface GetTasksResponse {
  data?: { project?: { tasks?: { edges: { node: TaskNode }[] } } }
}

const TASKS_QUERY = `
query TasksByFolder($projectName: String!, $folderIds: [String!]!) {
  project(name: $projectName) {
    tasks(folderIds:$folderIds) {
      edges {
        node {
          id
          name
          label
          taskType
          assignees
          active
          status
          tags
          allAttrib
          folder {
            id
            name
            label
            parents
            path
          }
        }
      }
    }
  }
}
`

const getTasks = api.injectEndpoints({
  endpoints: (build) => ({
    getTasks: build.query<TaskGroup[], GetTasksArg>({
      query: ({ projectName, folderIds }) => ({
        url: '/graphql',
        method: 'POST',
        body: {
          query: TASKS_QUERY,
          variables: { projectName, folderIds },
        },
      }),
      transformResponse: (response: GetTasksResponse, _meta, { userName }) =>
        parseTasksList(response.data?.project?.tasks?.edges, userName),
      // a task changes on other pages: its status and assignees are filtered here
      providesTags: (result = []) => [
        'project',
        ...result
          .flatMap((group) => group.children || group)
          .map(({ data }) => ({ type: 'task' as const, id: data.id })),
      ],
    }),
  }),
  overrideExisting: true,
})

export const { useGetTasksQuery } = getTasks
