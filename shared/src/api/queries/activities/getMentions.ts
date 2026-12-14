import { activityFeedApi } from '@shared/api/generated'
import { normalizeQueryError } from '@shared/api/base/queryError'
import type {
  FolderSuggestionItem,
  SuggestEntityMentionApiArg,
  SuggestEntityMentionApiResponse,
  VersionSuggestionItem,
} from '@shared/api/generated'

// the suggestions, versions with the folder of their product (for `sh010/renderMain/v001`)
export type EntityMentionSuggestions = SuggestEntityMentionApiResponse

// the folders of suggested versions, the suggestions leave them out
const VERSION_FOLDERS_QUERY = `
  query MentionVersionFolders($projectName: String!, $ids: [String!]!, $first: Int!) {
    project(name: $projectName) {
      versions(ids: $ids, first: $first) {
        edges { node { id product { folder { id name label folderType } } } }
      }
    }
  }
`

const enhancedMentionsApi = activityFeedApi.enhanceEndpoints({
  endpoints: {
    suggestEntityMention: {},
  },
})

const injectedApi = enhancedMentionsApi.injectEndpoints({
  endpoints: (build) => ({
    getEntityMentions: build.query<EntityMentionSuggestions, SuggestEntityMentionApiArg>({
      queryFn: async (args, { dispatch }, _extraOptions, baseQuery) => {
        const { projectName } = args

        // the folder of each version as the parent of its product
        const addVersionFolders = async (
          versions: VersionSuggestionItem[] = [],
        ): Promise<VersionSuggestionItem[]> => {
          const ids = versions.filter((v) => v.parent && !v.parent.parent).map((v) => v.id)
          if (!ids.length) return versions
          const res = await baseQuery({
            document: VERSION_FOLDERS_QUERY,
            variables: { projectName, ids, first: ids.length },
          })
          const edges: { node: { id: string; product: { folder: FolderSuggestionItem } } }[] =
            (res.data as any)?.project?.versions?.edges ?? []
          const folders = new Map(edges.map(({ node }) => [node.id, node.product.folder]))
          return versions.map((v) =>
            v.parent && folders.has(v.id)
              ? { ...v, parent: { ...v.parent, parent: folders.get(v.id) } }
              : v,
          )
        }

        const res = await dispatch(
          enhancedMentionsApi.endpoints.suggestEntityMention.initiate(args),
        )

        if (res.error) {
          return { error: normalizeQueryError(res.error) }
        }

        const versions = await addVersionFolders(res.data?.versions).catch(() => res.data?.versions)
        return { data: { ...res.data, versions } }
      },
      providesTags: [{ type: 'team' as const, id: 'LIST' }],
    }),
  }),
})

export const { useGetEntityMentionsQuery } = injectedApi
export { injectedApi as mentionsQueries }
