import { expect, test } from '../fixtures'
import { DetailsPanel } from '../pages/DetailsPanel'

const NOTES = ['Dailies note', 'Client note', 'Plain note']

test('filter the feed by any, this and no review session', async ({ page, api, projectName }) => {
  const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  const product = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
  const version = await api.createVersion(projectName, { productId: product.id, version: 1 })
  const createList = async (label: string, entityListType: string) => {
    const id = await api.createEntityList(projectName, {
      label,
      entityType: 'version',
      entityListType,
    })
    await api.addEntityListItem(projectName, id, version.id)
    const [item] = (await api.getEntityList(projectName, id)).items
    return { id, itemId: item.id }
  }
  const dailies = await createList('Dailies', 'review-session')
  const client = await createList('Client', 'review-session')
  const ordinary = await createList('Ordinary', 'generic')
  const comment = (body: string, entityList?: string) =>
    api.createComment(projectName, 'version', version.id, body, entityList ? { entityList } : {})
  await comment('Dailies note', dailies.id)
  await comment('Client note', client.id)
  await comment('Plain note')

  const panel = new DetailsPanel(page)
  const expectShown = async (...shown: string[]) => {
    for (const note of NOTES) {
      await expect(panel.comment(note)).toHaveCount(shown.includes(note) ? 1 : 0)
    }
  }

  // the review page may show cards instead of the table, the details panel shows either way
  await page.goto(
    `/projects/${projectName}/reviews?review=${dailies.id}&listItemId=${dailies.itemId}`,
  )
  await expect(panel.comment('Plain note')).toBeVisible({ timeout: 30_000 })
  await expectShown(...NOTES)

  await panel.filterFeedByReviewSession('This review session')
  await expectShown('Dailies note')
  await panel.filterFeedByReviewSession('Any review session')
  await expectShown('Dailies note', 'Client note')
  await panel.filterFeedByReviewSession('No review session')
  await expectShown('Plain note')

  // an ordinary list is not a review session
  await page.goto(
    `/projects/${projectName}/lists?list=${ordinary.id}&listItemId=${ordinary.itemId}`,
  )
  await expect(panel.comment('Plain note')).toBeVisible({ timeout: 30_000 })
  expect(await panel.openReviewSessionFilter()).toEqual(['Any review session', 'No review session'])
})
