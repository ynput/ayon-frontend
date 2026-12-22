import { Page } from '@playwright/test'
import { graphqlOperation } from './graphql'

export const holdFolderTasks = async (page: Page, folderId: string) => {
  let release!: () => void
  let captured!: () => void
  const released = new Promise<void>((resolve) => (release = resolve))
  const responseCaptured = new Promise<void>((resolve) => (captured = resolve))

  await page.route('**/graphql', async (route) => {
    const request = route.request()
    if (
      graphqlOperation(request) !== 'GetTasksByParent' ||
      !request.postDataJSON().variables?.parentIds?.includes(folderId)
    ) {
      return route.continue()
    }

    const response = await route.fetch()
    captured()
    await released
    await route.fulfill({ response })
  })

  return { responseCaptured, release }
}
