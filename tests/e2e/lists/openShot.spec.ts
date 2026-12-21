import { menuItem } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { DetailsPanel } from '../pages/DetailsPanel'
import { ListsPage } from '../pages/ListsPage'
import { ProductsPage } from '../pages/ProductsPage'
import { seedReviewVersions } from '../review/seed'
import type { AyonApi } from '../support/api'
import type { Page } from '@playwright/test'

async function openDailies(
  page: Page,
  api: AyonApi,
  projectName: string,
  view: 'reviews' | 'lists',
) {
  const { shot, versions } = await seedReviewVersions(api, projectName, [[]])
  // A second shot makes selecting the entire project distinguishable from selecting sh010.
  const other = await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot' })
  const product = await api.createProduct(projectName, { folderId: other.id, name: 'otherRender' })
  await api.createVersion(projectName, { productId: product.id })
  const review = view === 'reviews'
  const id = await api.createEntityList(projectName, {
    label: 'Dailies',
    entityType: review ? 'version' : 'folder',
    ...(review ? { entityListType: 'review-session' as const } : {}),
  })
  const item = review
    ? versions[0]
    : await api.createFolder(projectName, {
        name: 'child',
        folderType: 'Folder',
        parentId: shot.id,
      })
  await api.addEntityListItem(projectName, id, item.id)
  await api.setWorkingViewSettings(view, projectName, {
    displayStyle: 'table',
    columns: ['name', 'folder_entity'].map((name) => ({ name, visible: true })),
  })
  const lists = new ListsPage(page)
  await lists.goto(projectName, view)
  await lists.openList('Dailies')
  return lists
}

async function expectOnlyShot(page: Page) {
  await expect(page.locator('tr[id^="slicer-hierarchy-"]:has(.selected) .value')).toHaveText([
    /sh010/,
  ])
}

test('Open in products switches from the Lists slicer to the selected shot', async ({
  page,
  api,
  projectName,
}) => {
  await api.setWorkingViewSettings('versions', projectName, {
    sliceType: 'entityList',
    sliceTypes: ['entityList'],
  })
  const lists = await openDailies(page, api, projectName, 'reviews')
  await lists.itemNameCell('renderMain').click({ button: 'right' })
  await menuItem(page, 'Open in products').click()
  await expectOnlyShot(page)
  await expect(new ProductsPage(page).nameCells()).toHaveText([/renderMain/])
})

test('Open in overview selects only the version’s shot', async ({ page, api, projectName }) => {
  const lists = await openDailies(page, api, projectName, 'reviews')
  await lists.itemNameCell('renderMain').click({ button: 'right' })
  await menuItem(page, 'Open in overview').click()
  await expect(page).toHaveURL(/\/overview[?]/)
  await expectOnlyShot(page)
})

test('double-clicking a version opens details and middle-clicking Products leaves Review open', async ({
  page,
  api,
  projectName,
  context,
}) => {
  const lists = await openDailies(page, api, projectName, 'reviews')
  const version = lists.itemNameCell('renderMain')
  await version.dblclick()
  const panel = new DetailsPanel(page)
  await panel.expectOpenFor('renderMain')
  await version.click({ button: 'right' })
  const opened = context.waitForEvent('page')
  await menuItem(page, 'Open in products').click({ button: 'middle' })
  const products = await opened
  await expect(new ProductsPage(products).nameCells()).toHaveText([/renderMain/])
  await products.close()
  await expect(version).toBeVisible()
  await panel.expectOpenFor('renderMain')
})

for (const view of ['reviews', 'lists'] as const) {
  test(`the displayed folder opens details on click and Products on double-click in ${view}`, async ({
    page,
    api,
    projectName,
  }) => {
    const lists = await openDailies(page, api, projectName, view)
    const name = lists
      .itemCell(view === 'reviews' ? 'renderMain' : 'child', 'folder_entity')
      .getByText('sh010')
    await name.click()
    await new DetailsPanel(page).expectOpenFor('sh010')
    await name.dblclick()
    await expect(page).toHaveURL(/\/products[?]/)
    await expect(new ProductsPage(page).nameCells()).toHaveText([/renderMain/])
  })
}

for (const showGrid of [false, true]) {
  test(`Open in overview from Products selects only the shot (${showGrid ? 'grid' : 'table'})`, async ({
    page,
    api,
    projectName,
  }) => {
    await seedReviewVersions(api, projectName, [[]])
    const other = await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot' })
    const product = await api.createProduct(projectName, { folderId: other.id, name: 'otherRender' })
    await api.createVersion(projectName, { productId: product.id })
    await api.setWorkingViewSettings('versions', projectName, { showGrid, showProducts: !showGrid })
    await page.goto(`/projects/${projectName}/products`)
    const target = showGrid
      ? page.locator('.entity-card').filter({ hasText: 'renderMain' })
      : new ProductsPage(page).nameCells().filter({ hasText: 'renderMain' })
    await target.click({ button: 'right', timeout: 30_000 })
    await menuItem(page, 'Open in overview').click()
    await expect(page).toHaveURL(/\/overview[?]/)
    await expectOnlyShot(page)
  })
}
