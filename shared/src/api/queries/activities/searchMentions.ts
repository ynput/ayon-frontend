import { gqlApi } from '@shared/api/generated'

// entities that can be mentioned by id (pasted links, picks), the ones the details panel can open.
// Searching them is the project search's (`useProjectMentions`), a power feature.
export type MentionSearchType = 'folder' | 'task' | 'version'

export interface MentionSearchArgs {
  projectName: string
  // the entities to get, e.g. the ones picked in the entity picker or a pasted link names
  ids: string[]
  types: MentionSearchType[]
  // results per type
  first: number
}

export interface MentionSearchFolder {
  id: string
  name: string
  label?: string | null
  folderType: string
  path: string
}

export interface MentionSearchTask {
  id: string
  name: string
  label?: string | null
  taskType: string
  folder: { path: string }
}

export interface MentionSearchVersion {
  id: string
  name: string
  version: number
  createdAt: string
  product: { name: string; productType: string; folder: { path: string } }
}

export interface MentionSearchResult {
  folders: MentionSearchFolder[]
  tasks: MentionSearchTask[]
  versions: MentionSearchVersion[]
}

// one request for every type, the ones not asked for are skipped
const SEARCH_MENTIONS_QUERY = `
  query MentionEntities(
    $projectName: String!
    $ids: [String!]
    $first: Int!
    $folders: Boolean!
    $tasks: Boolean!
    $versions: Boolean!
  ) {
    project(name: $projectName) {
      folders(ids: $ids, first: $first) @include(if: $folders) {
        edges { node { id name label folderType path } }
      }
      tasks(ids: $ids, first: $first) @include(if: $tasks) {
        edges { node { id name label taskType folder { path } } }
      }
      versions(ids: $ids, first: $first) @include(if: $versions) {
        edges {
          node {
            id
            name
            version
            createdAt
            product { name productType folder { path } }
          }
        }
      }
    }
  }
`

const nodes = <T>(connection?: { edges: { node: T }[] }) =>
  connection?.edges.map((e) => e.node) ?? []

const injectedApi = gqlApi.injectEndpoints({
  endpoints: (build) => ({
    searchMentionEntities: build.query<MentionSearchResult, MentionSearchArgs>({
      // the graphql base query, its errors keep the `{ status, data }` shape
      query: ({ projectName, ids, types, first }) => ({
        document: SEARCH_MENTIONS_QUERY,
        variables: {
          projectName,
          ids,
          first,
          folders: types.includes('folder'),
          tasks: types.includes('task'),
          versions: types.includes('version'),
        },
      }),
      transformResponse: (res: any) => {
        const project = res?.project
        return {
          folders: nodes(project?.folders),
          tasks: nodes(project?.tasks),
          versions: nodes(project?.versions),
        }
      },
      // names change, every lookup refetches
      keepUnusedDataFor: 0,
    }),
  }),
})

export { injectedApi as mentionSearchQueries }
