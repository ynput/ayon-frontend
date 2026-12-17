import { expect, test } from '../fixtures'
import { OverviewPage } from '../pages/OverviewPage'

const NOTES = ['Folder note', 'Task note', 'Version note']

test('filter the feed of a folder by the entity type of the comments', async ({
  page,
  api,
  projectName,
}) => {
  const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  const task = await api.createTask(projectName, {
    folderId: shot.id,
    name: 'lighting',
    taskType: 'Lighting',
  })
  const product = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
  const version = await api.createVersion(projectName, { productId: product.id, version: 1 })
  await api.createComment(projectName, 'folder', shot.id, 'Folder note')
  await api.createComment(projectName, 'task', task.id, 'Task note')
  await api.createComment(projectName, 'version', version.id, 'Version note')

  const overview = new OverviewPage(page)
  await overview.goto(projectName)
  const panel = await overview.openDetails('sh010')
  const expectShown = async (...shown: string[]) => {
    for (const note of NOTES) {
      await expect(panel.comment(note)).toHaveCount(shown.includes(note) ? 1 : 0)
    }
  }
  await expectShown(...NOTES)

  await panel.filterFeedByEntityType('Version')
  await expectShown('Version note')
  await panel.entityTypeFilterChip.getByRole('button', { name: 'close', exact: true }).click()
  await panel.filterFeedByEntityType('Task', 'Folder')
  await expectShown('Task note', 'Folder note')
})
