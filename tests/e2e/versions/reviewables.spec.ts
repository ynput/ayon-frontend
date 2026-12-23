import { expect, test } from '../fixtures'
import { MEDIA } from '../media'
import { DetailsPanel } from '../pages/DetailsPanel'
import { ProductsPage } from '../pages/ProductsPage'
import { ReviewablesTab } from '../pages/ReviewablesTab'
import { ViewerPage } from '../pages/ViewerPage'
import { seedReviewVersions } from '../review/seed'
import { menuItem, toast } from '@ynput/ayon-e2e'
import { answerConfirm, expectConfirm, recordChanges } from '../support/confirm'

test.describe('version reviewables', () => {
  test('upload a video to a version from the viewer', async ({ page, api, projectName }) => {
    const {
      versions: [v1],
    } = await seedReviewVersions(api, projectName, [[]])
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openInViewer('renderMain - v001')
    const viewer = new ViewerPage(page)
    await viewer.expectVersion('v001')
    await expect(viewer.root.getByRole('heading', { name: /no online reviewables/i })).toBeVisible()

    await viewer.uploadInput.setInputFiles(MEDIA.navyVideo.path)

    await expect
      .poll(async () =>
        (await api.listReviewables(projectName, v1.id)).map((r) => [r.filename, r.availability]),
      )
      .toEqual([[MEDIA.navyVideo.fileName, 'ready']])
    const [uploaded] = await api.listReviewables(projectName, v1.id)
    await viewer.expectVideo(uploaded.fileId, MEDIA.navyVideo)
    await expect(viewer.reviewableCard(uploaded.fileId)).toHaveClass(/selected/)
  })

  test('the files tab lists reviewables with their status', async ({ page, api, projectName }) => {
    const {
      versions: [v1],
    } = await seedReviewVersions(api, projectName, [
      [{ media: MEDIA.navyVideo, label: 'main' }, { media: MEDIA.unsupportedVideo }],
    ])
    const [playable, unsupported] = v1.reviewables
    expect([playable.availability, unsupported.availability]).toEqual([
      'ready',
      'conversionRequired',
    ])
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openDetails('renderMain - v001')
    const panel = new DetailsPanel(page)
    await panel.expectOpenFor('renderMain')

    const files = new ReviewablesTab(panel)
    await files.open()

    await expect(files.card(playable.fileId)).toContainText('main')
    await expect(files.card(playable.fileId)).toContainText(MEDIA.navyVideo.fileName)
    await expect(files.card(unsupported.fileId)).toContainText(MEDIA.unsupportedVideo.fileName)
    await expect(files.card(unsupported.fileId)).toContainText('Unsupported')
    await expect(files.cards).toHaveCount(2)
  })

  test('delete a reviewable from the files tab', async ({ page, api, projectName }) => {
    const {
      versions: [v1],
    } = await seedReviewVersions(api, projectName, [
      [
        { media: MEDIA.navyVideo, label: 'main' },
        { media: MEDIA.stillImage, label: 'still' },
      ],
    ])
    const [video, still] = v1.reviewables
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openDetails('renderMain - v001')
    const panel = new DetailsPanel(page)
    await panel.expectOpenFor('renderMain')
    const files = new ReviewablesTab(panel)
    await files.open()
    await expect(files.card(still.fileId)).toBeVisible()

    const changes = recordChanges(page, /\/activities\//)
    const askDelete = async () => {
      await files.card(still.fileId).click({ button: 'right' })
      await menuItem(page, 'Delete').click()
      await expectConfirm(page, {
        header: 'Delete still',
        message: 'Are you sure you want to delete this reviewable?',
        cancel: 'Cancel',
        confirm: 'Delete',
      })
    }
    await askDelete()
    await answerConfirm(page, 'close')
    await expect(files.card(still.fileId)).toBeVisible()
    expect(await api.listReviewables(projectName, v1.id)).toHaveLength(2)
    expect(changes).toEqual([])

    // a refused delete keeps the file and says so
    const activity = `**/api/projects/${projectName}/activities/${still.activityId}`
    await page.route(activity, (route) => route.fulfill({ status: 500, json: { detail: 'No' } }))
    await askDelete()
    await answerConfirm(page, 'Delete')
    await expect(toast(page, 'Error deleting Reviewable: No')).toBeVisible()
    await expect(toast(page, 'deleted')).toHaveCount(0)
    await expect(files.card(still.fileId)).toBeVisible()
    await page.unroute(activity)

    await askDelete()
    await answerConfirm(page, 'Delete')

    await expect(files.card(still.fileId)).toBeHidden()
    await expect(files.card(video.fileId)).toBeVisible()
    await expect
      .poll(async () => (await api.listReviewables(projectName, v1.id)).map((r) => r.fileId))
      .toEqual([video.fileId])
  })

  // FLAG (app bug): a version whose only reviewable needs conversion shows an empty viewer, no message
  // fixed in ynput/ayon-frontend#2408, switch back to test() once it is merged
  test.fixme(
    'the viewer explains when a version has no playable reviewable',
    async ({ page, api, projectName }) => {
      await seedReviewVersions(api, projectName, [[{ media: MEDIA.unsupportedVideo }]])
      const products = new ProductsPage(page)
      await products.goto(projectName)
      await products.openInViewer('renderMain - v001')
      const viewer = new ViewerPage(page)
      await viewer.expectVersion('v001')

      await expect(viewer.root.getByText(/not supported|needs conversion/)).toBeVisible()
    },
  )
})
