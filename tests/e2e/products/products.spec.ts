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

  test('resetting the working view shows hidden columns and removes grouping', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
    await api.createVersion(projectName, { productId: render.id, version: 1 })
    const anim = await api.createProduct(projectName, { folderId: shot.id, name: 'animMain' })
    await api.createVersion(projectName, { productId: anim.id, version: 1 })
    // FLAG: a new working view and a reset copy the studio default view when the server has one
    await api.setWorkingViewSettings('versions', projectName, {})
    await page.route('**/api/views/versions/base*', (route) =>
      route.fulfill({ status: 404, json: { code: 404, detail: 'Base view not found' } }),
    )
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await expect(products.columnHeader('status')).toBeVisible()

    await products.columnMenu('status', 'Hide column')
    await products.groupBy('Status')
    await expect(products.columnHeader('status')).toBeHidden()
    await expect(products.groupRows().first()).toBeVisible()
    await expect
      .poll(async () => (await api.getWorkingViewSettings('versions', projectName))?.groupBy)
      .toBe('status')

    await products.resetWorkingView()

    await expect(products.columnHeader('status')).toBeVisible()
    await expect(products.groupRows()).toHaveCount(0)
    await expect
      .poll(async () =>
        (await products.table.getByRole('row').allTextContents())
          .map((text) => text.match(/(anim|render)Main - v\d{3}/)?.[0])
          .filter(Boolean),
      )
      .toEqual(['animMain - v001', 'renderMain - v001'])
  })

  test('edit a version description from the table while its comment stays read-only', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
    const v1 = await api.createVersion(projectName, {
      productId: render.id,
      version: 1,
      attrib: { comment: 'Published from Nuke' },
    })
    await api.setWorkingViewColumns('versions', projectName, [
      'name',
      'attrib_description',
      'attrib_comment',
    ])

    const products = new ProductsPage(page)
    await products.goto(projectName)
    const comment = products.cell('renderMain - v001', 'attrib_comment')
    await expect(comment).toContainText('Published from Nuke')
    // text cells edit in a markdown editor that opens in a popover outside the cell
    const editor = page.locator('.md-content[contenteditable="true"]')

    await comment.dblclick()
    await expect(editor).toHaveCount(0)
    await expect(comment.locator('input')).toHaveCount(0)

    const description = products.cell('renderMain - v001', 'attrib_description')
    await description.dblclick()
    await expect(editor).toBeFocused()
    await page.keyboard.type('Warmer grade for the client')
    await page.keyboard.press('Enter')

    await expect(description).toContainText('Warmer grade for the client')
    await expect
      .poll(async () => (await api.getVersion(projectName, v1.id)).attrib.description)
      .toBe('Warmer grade for the client')
    await expect(comment).toContainText('Published from Nuke')
  })

  test('a link written between other words in a text attribute opens in a new tab', async ({
    page,
    api,
    projectName,
  }) => {
    const url = 'https://example.com/review/42'
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
    await api.createVersion(projectName, {
      productId: render.id,
      version: 1,
      attrib: { comment: `Notes: ${url} from the review` },
    })
    await api.setWorkingViewColumns('versions', projectName, ['name', 'attrib_comment'])
    await page.context().route(`${url}**`, (route) => route.fulfill({ body: 'review notes' }))

    const products = new ProductsPage(page)
    await products.goto(projectName)
    const link = products.cell('renderMain - v001', 'attrib_comment').getByRole('link')

    await expect(link).toBeVisible()
    await expect(link).toHaveAttribute('target', '_blank')
    const [tab] = await Promise.all([page.context().waitForEvent('page'), link.click()])
    await expect(tab).toHaveURL(url)
  })
})
