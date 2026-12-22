import { expect, test } from '../fixtures'
import { ProductsPage } from '../pages/ProductsPage'

test('the grid size slider resizes the cards, and the size is kept', async ({
  page,
  api,
  projectName,
}) => {
  const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  const product = await api.createProduct(projectName, { folderId: folder.id, name: 'renderMain' })
  const version = await api.createVersion(projectName, { productId: product.id })
  const products = new ProductsPage(page)
  await products.goto(projectName)
  await page.getByRole('button', { name: 'grid_view', exact: true }).click()
  await page.getByRole('button', { name: 'settings Customize', exact: true }).click()
  const card = page.locator(`[data-entity-id="${version.id}"] .entity-card`)
  const cardWidth = async () => (await card.boundingBox())!.width
  const slider = page.getByRole('slider', { name: 'Grid size' })
  await expect(slider).toHaveValue('200')
  await expect(card).toBeVisible()
  const before = await cardWidth()

  const track = (await slider.boundingBox())!
  const y = track.y + track.height / 2
  await page.mouse.move(track.x + track.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(track.x + track.width, y, { steps: 10 })

  // the cards follow the slider before it is let go
  await expect(slider).toHaveValue('300')
  await expect.poll(cardWidth).toBeGreaterThan(before * 1.2)
  await page.mouse.up()

  await expect
    .poll(async () => (await api.getWorkingViewSettings('versions', projectName))?.gridHeight)
    .toBe(300)
  await page.reload()
  await expect(card).toBeVisible({ timeout: 30_000 })
  await expect.poll(cardWidth).toBeGreaterThan(before * 1.2)
})
