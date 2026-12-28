import { expect, test } from '../fixtures'
import { ListsPage } from '../pages/ListsPage'
import { ProductsPage } from '../pages/ProductsPage'
import { SearchFilterBar } from '../pages/SearchFilterBar'
import { requireAddon } from '../support/addons'
import type { AyonApi } from '../support/api'

// v001 and v002 are Approved, v003 is In progress; all three are in the list "Dailies"
const createVersionList = async (api: AyonApi, projectName: string) => {
  const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  const product = await api.createProduct(projectName, {
    folderId: shot.id,
    name: 'renderMain',
    productType: 'render',
  })
  const listId = await api.createEntityList(projectName, {
    label: 'Dailies',
    entityType: 'version',
  })
  for (const [version, status] of [
    [1, 'Approved'],
    [2, 'Approved'],
    [3, 'In progress'],
  ] as const) {
    const { id } = await api.createVersion(projectName, { productId: product.id, version, status })
    await api.addEntityListItem(projectName, listId, id)
  }
}

test('version list: the Version filter keeps Latest Done, Latest and version numbers', async ({
  page,
  api,
  projectName,
}) => {
  await createVersionList(api, projectName)

  const lists = new ListsPage(page)
  await lists.goto(projectName)
  await lists.openList('Dailies')
  await expect(lists.itemNameCells()).toHaveText([/v001/, /v002/, /v003/])

  const filters = new SearchFilterBar(page)
  await filters.add('Version', 'Latest Done')
  await expect(lists.itemNameCells()).toHaveText([/v002/])

  // typed as the table shows it
  await filters.remove('Version')
  await filters.add('Version')
  await page.locator('.search-filter input:focus').fill('v003')
  await page.keyboard.press('Enter')
  await expect(lists.itemNameCells()).toHaveText([/v003/])
  await filters.expectChip('Version', '3')

  // Latest together with a version number: both apply, as on the Products page
  await api.setWorkingViewSettings('lists', projectName, {
    filter: {
      operator: 'and',
      conditions: [{ key: 'entity_version', operator: 'in', value: ['latest', '3'] }],
    },
  })
  await lists.goto(projectName)
  await lists.openList('Dailies')
  await expect(lists.itemNameCells()).toHaveText([/v003/])
})

test('version list: a version number can be excluded, Latest only included', async ({
  page,
  api,
  projectName,
}) => {
  // Excludes needs a Power Pack license
  await requireAddon(api, 'powerpack', { license: true })
  await createVersionList(api, projectName)
  await api.setWorkingViewSettings('lists', projectName, {
    filter: {
      operator: 'and',
      conditions: [{ key: 'entity_version', operator: 'in', value: ['3'] }],
    },
  })

  const lists = new ListsPage(page)
  await lists.goto(projectName)
  await lists.openList('Dailies')
  await expect(lists.itemNameCells()).toHaveText([/v003/])

  const filters = new SearchFilterBar(page)
  await filters.edit('Version')
  await filters.excludes().click()
  await expect(lists.itemNameCells()).toHaveText([/v001/, /v002/])

  // the server can't leave out the latest: picking it turns Excludes off
  await filters.pickInstead('Latest')
  await expect(filters.excludes()).toBeHidden()
  await filters.close()
  await expect(lists.itemNameCells()).toHaveText([/v003/])
})

test('products page: excluding Latest never shows only the latest versions', async ({
  page,
  api,
  projectName,
}) => {
  await createVersionList(api, projectName)
  const products = new ProductsPage(page)
  const exclude = (...versions: string[]) =>
    api.setWorkingViewSettings('versions', projectName, {
      filter: {
        operator: 'and',
        conditions: [{ key: 'version_version', operator: 'notin', value: versions }],
      },
    })

  await exclude('latest')
  await products.goto(projectName)
  await expect(products.row('renderMain')).toHaveCount(3)

  await exclude('latest', '3')
  await products.goto(projectName)
  await expect(products.row('renderMain')).toHaveCount(2)
  await expect(products.row('v003')).toHaveCount(0)
})
