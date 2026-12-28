import { expect, test } from '../fixtures'
import { MEDIA } from '../media'
import { OverviewPage } from '../pages/OverviewPage'
import { ViewerPage } from '../pages/ViewerPage'

test.describe('viewer with several products', () => {
  test('a folder opens on the product with the newest reviewable', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const productB = await api.createProduct(projectName, { folderId: shot.id, name: 'renderB' })
    const versionB = await api.createVersion(projectName, { productId: productB.id, version: 1 })
    const productA = await api.createProduct(projectName, { folderId: shot.id, name: 'renderA' })
    const versionA = await api.createVersion(projectName, { productId: productA.id, version: 1 })
    // renderB gets the oldest and the newest reviewable, renderA one in between
    await api.uploadReviewable(projectName, versionB.id, MEDIA.navyVideo.path, { label: 'old' })
    await api.uploadReviewable(projectName, versionA.id, MEDIA.greenVideo.path)
    const newest = await api.uploadReviewable(projectName, versionB.id, MEDIA.navyVideo.path, {
      label: 'new',
    })

    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.rowMenu('sh010', 'Open in viewer')

    const viewer = new ViewerPage(page)
    await viewer.expectOpen()
    // FLAG: the button text includes the product type's icon ligature
    await expect(viewer.root.getByRole('button', { name: /^Product: / })).toContainText('renderB')
    await viewer.expectVersion('v001')
    await expect(viewer.reviewableCard(newest.fileId)).toBeVisible()
  })
})
