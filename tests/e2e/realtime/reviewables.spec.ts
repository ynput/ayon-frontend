import { Page } from '@playwright/test'
import { signInAs } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { MEDIA } from '../media'
import { DetailsPanel } from '../pages/DetailsPanel'
import { ProductsPage } from '../pages/ProductsPage'
import { ReviewablesTab } from '../pages/ReviewablesTab'
import { seedReviewVersions } from '../review/seed'
import { LiveUpdates } from './live'

const openReviewables = async (page: Page, projectName: string) => {
  const products = new ProductsPage(page)
  await products.goto(projectName)
  await products.openDetails('renderMain - v001')
  const panel = new DetailsPanel(page)
  await panel.expectOpenFor('renderMain')
  const files = new ReviewablesTab(panel)
  await files.open()
  return files
}

test('a reviewable another user uploads appears in my open Files tab without reloading', async ({
  page,
  api,
  projectName,
  browser,
  createUser,
  accessGroup,
}) => {
  const viewer = await createUser({ accessGroups: { [projectName]: [accessGroup] } })
  const {
    versions: [version],
  } = await seedReviewVersions(api, projectName, [[{ media: MEDIA.navyVideo, label: 'main' }]])
  const [existing] = version.reviewables
  const uploaderFiles = await openReviewables(page, projectName)
  await expect(uploaderFiles.card(existing.fileId)).toBeVisible()

  const session = await signInAs(browser, viewer.name, viewer.password)
  try {
    const live = new LiveUpdates(session.page)
    const viewerFiles = await openReviewables(session.page, projectName)
    await expect(viewerFiles.card(existing.fileId)).toBeVisible()
    await live.expectSubscribed('reviewable.process', projectName)

    const media = MEDIA.stillImage
    const newReviewable = viewerFiles.section.getByText(media.fileName, { exact: true })
    await expect(newReviewable).toBeHidden()
    await session.page.bringToFront()
    const documentTimeOrigin = await session.page.evaluate(() => performance.timeOrigin)

    await uploaderFiles.section.locator('input[type="file"]').setInputFiles(media.path)
    await expect
      .poll(async () => (await api.listReviewables(projectName, version.id)).map((r) => r.filename))
      .toContain(media.fileName)

    await expect(
      newReviewable,
      'the observing user sees the newly uploaded reviewable',
    ).toBeVisible({
      timeout: 20_000,
    })
    expect(await session.page.evaluate(() => performance.timeOrigin)).toBe(documentTimeOrigin)
  } finally {
    await session.context.close()
  }
})
