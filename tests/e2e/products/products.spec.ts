import { expect, test } from '../fixtures'
import { DetailsPanel } from '../pages/DetailsPanel'
import { addToList } from '../pages/ListsPage'
import { ProductsPage } from '../pages/ProductsPage'
import { menuItem } from '@ynput/ayon-e2e'

test.describe('products', () => {
  test('published versions are listed with their product', async ({ page, api, projectName }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, {
      folderId: shot.id,
      name: 'renderMain',
      productType: 'render',
    })
    await api.createVersion(projectName, { productId: render.id, version: 1 })
    await api.createVersion(projectName, { productId: render.id, version: 2 })
    const model = await api.createProduct(projectName, {
      folderId: shot.id,
      name: 'modelMain',
      productType: 'model',
    })
    await api.createVersion(projectName, { productId: model.id, version: 1 })

    await page.goto(`/projects/${projectName}/products`)

    // the default view of a new project lists every version as a row
    await expect(page.getByRole('row').filter({ hasText: 'renderMain - v002' })).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.getByRole('row').filter({ hasText: 'renderMain - v001' })).toBeVisible()
    await expect(page.getByRole('row').filter({ hasText: 'modelMain - v001' })).toBeVisible()
    await expect(page.getByRole('row').filter({ hasText: /Main - v\d{3}/ })).toHaveCount(3)
  })

  test('double clicking a product opens its details', async ({ page, api, projectName }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
    await api.createVersion(projectName, { productId: render.id, version: 1 })

    await page.goto(`/projects/${projectName}/products`)
    const renderRow = page.getByRole('row').filter({ hasText: 'renderMain' }).first()
    await expect(renderRow).toBeVisible({ timeout: 30_000 })
    await renderRow.getByText('renderMain').dblclick()

    await new DetailsPanel(page).expectOpenFor('renderMain')
  })

  test('right-clicking another card in the grid keeps the selection', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
    const v1 = await api.createVersion(projectName, { productId: render.id, version: 1 })
    const v2 = await api.createVersion(projectName, { productId: render.id, version: 2 })
    const listId = await api.createEntityList(projectName, {
      label: 'Dailies versions',
      entityType: 'version',
    })

    const products = new ProductsPage(page)
    await products.goto(projectName)
    await page.getByRole('button', { name: 'grid_view', exact: true }).click()
    const card = (id: string) => page.locator(`[data-entity-id="${id}"] .entity-card`)
    const panel = new DetailsPanel(page)
    await card(v1.id).getByText('renderMain').click()
    await expect(panel.header).toContainText('v001')

    await card(v2.id).click({ button: 'right' })

    await expect(menuItem(page, 'Add to list (v002)')).toBeVisible()
    await expect(card(v1.id)).toHaveClass(/active/)
    await expect(card(v2.id)).not.toHaveClass(/active/)
    await expect(panel.header).toContainText('v001')

    await menuItem(page, 'Add to list (v002)').click()
    await addToList(page, 'Dailies versions')

    await expect
      .poll(async () => (await api.getEntityList(projectName, listId)).items.map((i) => i.entityId))
      .toEqual([v2.id])
    await expect(card(v1.id)).toHaveClass(/active/)
    await expect(card(v2.id)).not.toHaveClass(/active/)
    await expect(panel.header).toContainText('v001')

    await card(v2.id).click({ button: 'right' })
    await menuItem(page, 'Show details').click()

    await expect(panel.header).toContainText('v002')
    await expect(card(v2.id)).toHaveClass(/active/)
    await expect(card(v1.id)).not.toHaveClass(/active/)
  })
})

test.describe('versions', () => {
  test('change a version status from the table', async ({ page, api, projectName }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
    const v1 = await api.createVersion(projectName, { productId: render.id, version: 1 })
    const v2 = await api.createVersion(projectName, { productId: render.id, version: 2 })

    const products = new ProductsPage(page)
    await products.goto(projectName)
    await expect(products.row('renderMain - v002')).toBeVisible()

    await products.setEnumCell('renderMain - v002', 'status', 'Approved')

    await expect(products.cell('renderMain - v002', 'status')).toContainText('Approved')
    await expect
      .poll(async () => (await api.getVersion(projectName, v2.id)).status)
      .toBe('Approved')
    expect((await api.getVersion(projectName, v1.id)).status).not.toBe('Approved')
  })

  test('editing a grouped version refreshes in the background', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, {
      folderId: shot.id,
      name: 'renderMain',
      productType: 'render',
    })
    await api.createVersion(projectName, { productId: render.id, version: 1 })
    const v2 = await api.createVersion(projectName, { productId: render.id, version: 2 })
    // grouped by a field the edit does not change, so the row stays in its group
    await api.setWorkingViewSettings('versions', projectName, { groupBy: 'productType' })

    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.table
      .locator('tr.group-row')
      .filter({ hasText: /render/i })
      .locator('.expander')
      .click()
    await expect(products.row('renderMain - v002')).toBeVisible()

    // note if the version rows ever leave the table, e.g. replaced by loading placeholders
    await page.evaluate(() => {
      const w = window as any
      w.rowsLeftTable = false
      const check = () => {
        const rows = Array.from(document.querySelectorAll('tr'))
        if (!rows.some((row) => row.textContent?.includes('renderMain - v001')))
          w.rowsLeftTable = true
      }
      new MutationObserver(check).observe(document.body, { subtree: true, childList: true })
    })
    const refetch = page.waitForResponse(
      (res) =>
        res.url().includes('/graphql') && !!res.request().postData()?.includes('GetVersions('),
    )

    await products.setEnumCell('renderMain - v002', 'status', 'Approved')

    await expect
      .poll(async () => (await api.getVersion(projectName, v2.id)).status)
      .toBe('Approved')
    await refetch
    await expect(products.cell('renderMain - v002', 'status')).toContainText('Approved')
    await expect(products.row('renderMain - v001')).toBeVisible()
    expect(await page.evaluate(() => (window as any).rowsLeftTable)).toBe(false)
  })
})
