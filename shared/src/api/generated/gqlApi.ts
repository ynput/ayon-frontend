import type { Api, DefinitionsFromApi } from '@reduxjs/toolkit/query'
import type { coreModuleName, reactHooksModuleName } from '@reduxjs/toolkit/query/react'
import type { ApiBaseQuery } from '../base'
import { api } from './graphql'

type Definitions = DefinitionsFromApi<typeof api>

// A named type, so the published types of every api that extends gqlApi refer to it instead of
// writing out all GraphQL endpoints again.
export type GqlDefinitions = { [Name in keyof Definitions]: Definitions[Name] }

export const gqlApi = api as Api<
  ApiBaseQuery,
  GqlDefinitions,
  'restApi',
  string,
  typeof coreModuleName | typeof reactHooksModuleName
>
