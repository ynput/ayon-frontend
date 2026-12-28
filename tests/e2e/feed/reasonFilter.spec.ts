import { expect, test } from '../fixtures'
import { OverviewPage } from '../pages/OverviewPage'

const NOTES = ['Own note', 'Version note', 'Mention note']

test('filter the feed of a folder by comments made on it, related ones and mentions', async ({
  page,
  api,
  projectName,
}) => {
  const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  const other = await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot' })
  const product = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
  const version = await api.createVersion(projectName, { productId: product.id, version: 1 })
  await api.createComment(projectName, 'folder', shot.id, 'Own note')
  await api.createComment(projectName, 'version', version.id, 'Version note')
  await api.createComment(
    projectName,
    'folder',
    other.id,
    `Mention note [sh010](folder:${shot.id})`,
  )

  const overview = new OverviewPage(page)
  await overview.goto(projectName)
  const panel = await overview.openDetails('sh010')
  const expectShown = async (...shown: string[]) => {
    for (const note of NOTES) {
      await expect(panel.comment(note)).toHaveCount(shown.includes(note) ? 1 : 0)
    }
  }
  await expectShown(...NOTES)
  const clear = () =>
    panel.reasonFilterChip.getByRole('button', { name: 'close', exact: true }).click()

  await panel.filterFeedByReason('Made here')
  await expectShown('Own note')
  await clear()
  await panel.filterFeedByReason('Mentioned')
  await expectShown('Mention note')
  await clear()
  await panel.filterFeedByReason('Related', 'Made here')
  await expectShown('Version note', 'Own note')
})
