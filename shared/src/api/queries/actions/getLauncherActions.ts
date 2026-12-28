import { gqlApi } from '@shared/api/generated'
import type { GetLauncherActionsQuery } from '@shared/api/generated'
import type {
  DefinitionsFromApi,
  OverrideResultType,
  TagTypesFromApi,
} from '@reduxjs/toolkit/query'

type Definitions = DefinitionsFromApi<typeof gqlApi>
type TagTypes = TagTypesFromApi<typeof gqlApi>
type UpdatedDefinitions = Omit<Definitions, 'GetLauncherActions'> & {
  GetLauncherActions: OverrideResultType<Definitions['GetLauncherActions'], string[]>
}

const enhancedLauncherActionsApi = gqlApi.enhanceEndpoints<TagTypes, UpdatedDefinitions>({
  endpoints: {
    // The tokens of the user's launcher actions that no launcher has taken yet. The launcher takes an
    // action from the server as the first thing it does.
    GetLauncherActions: {
      transformResponse: (res: GetLauncherActionsQuery) =>
        res.events.edges
          .filter(({ node }) => node.status === 'pending')
          .map(({ node }) => node.hash),
    },
  },
})

export const { useLazyGetLauncherActionsQuery } = enhancedLauncherActionsApi
