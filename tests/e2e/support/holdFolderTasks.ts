import { Page } from '@playwright/test'
import { graphqlOperation } from './graphql'

type GraphqlBody = { operationName?: string; variables?: Record<string, any> }

/** Holds the responses of the GraphQL requests that `matches` until `release()`; the others pass */
export const holdGraphql = async (page: Page, matches: (body: GraphqlBody) => boolean) => {
  let release!: () => void
  let captured!: () => void
  const released = new Promise<void>((resolve) => (release = resolve))
  const responseCaptured = new Promise<void>((resolve) => (captured = resolve))

  await page.route('**/graphql', async (route) => {
    const request = route.request()
    // the app sends no operationName, so it is read from the query
    const body = { ...request.postDataJSON(), operationName: graphqlOperation(request) }
    if (!matches(body)) return route.continue()

    const response = await route.fetch()
    captured()
    await released
    await route.fulfill({ response })
  })

  return { responseCaptured, release }
}

export const holdFolderTasks = (page: Page, folderId: string) =>
  holdGraphql(
    page,
    (body) =>
      body.operationName === 'GetTasksByParent' && !!body.variables?.parentIds?.includes(folderId),
  )
