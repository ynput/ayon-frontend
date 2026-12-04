import { menuItem, signedInContext } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { MEDIA } from '../media'
import { DetailsPanel } from '../pages/DetailsPanel'
import { ProductsPage } from '../pages/ProductsPage'
import { ReviewablesTab } from '../pages/ReviewablesTab'
import { seedReviewVersions } from '../review/seed'
import { apiAs } from '../support/api'

test('only the reviewable author and admins see Delete in the Files tab', async ({
  api,
  projectName,
  createUser,
  accessGroup,
  browser,
}, testInfo) => {
  const author = await createUser({ accessGroups: { [projectName]: [accessGroup] } })
  const admin = await createUser({ isAdmin: true })
  const manager = await createUser({ isManager: true })
  const {
    product,
    versions: [version],
  } = await seedReviewVersions(api, projectName, [[]])
  const authorApi = await apiAs(testInfo, author.name, author.password)
  const { fileId } = await authorApi
    .uploadReviewable(projectName, version.id, MEDIA.stillImage.path)
    .finally(() => authorApi.dispose())

  const cases = [
    { role: 'author', user: author, canDelete: true },
    { role: 'admin who did not upload the file', user: admin, canDelete: true },
    { role: 'manager who did not upload the file', user: manager, canDelete: false },
  ]
  for (const { role, user, canDelete } of cases) {
    await test.step(role, async () => {
      const context = await signedInContext(browser, user.name, user.password)
      try {
        const page = await context.newPage()
        const products = new ProductsPage(page)
        await products.goto(projectName)
        await products.openDetails(`${product.name} - ${version.name}`)
        const panel = new DetailsPanel(page)
        await panel.expectOpenFor(product.name)
        await panel.root.getByRole('button', { name: 'Files', exact: true }).click()
        const files = new ReviewablesTab(panel)
        await files.card(fileId).click({ button: 'right' })

        await expect(menuItem(page, `Author: ${author.name}`)).toBeVisible()
        await expect(menuItem(page, 'Download original')).toBeVisible()
        const deleteItem = menuItem(page, 'Delete')
        if (canDelete) {
          await expect(deleteItem).toBeVisible()
        } else {
          await expect(deleteItem).toHaveCount(0)
        }
      } finally {
        await context.close()
      }
    })
  }
})
