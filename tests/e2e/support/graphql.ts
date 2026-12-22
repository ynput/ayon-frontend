import { Request } from '@playwright/test'

/** The name of the GraphQL operation the request sends, undefined for any other request */
export const graphqlOperation = (request: Request): string | undefined => {
  if (new URL(request.url()).pathname !== '/graphql') return undefined
  const { query } = request.postDataJSON() ?? {}
  return /^\s*(?:query|mutation)\s+(\w+)/m.exec(query ?? '')?.[1]
}
