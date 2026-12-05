import { expect, test } from '../fixtures'
import { ProductsPage } from '../pages/ProductsPage'
import { AyonApi } from '../support/api'
import { dialog, menuItem } from '@ynput/ayon-e2e'

// product id -> ids of its versions, for the products that still exist
const productVersions = (api: AyonApi, projectName: string, productIds: string[]) => async () => {
  const data = await api.graphql(
    `query Products($projectName: String!, $ids: [String!]) {
      project(name: $projectName) {
        products(ids: $ids) { edges { node { id versionList { id } } } }
      }
    }`,
    { projectName, ids: productIds },
  )
  return Object.fromEntries(
    data.project.products.edges.map(({ node }: any) => [
      node.id,
      node.versionList.map((v: any) => v.id),
    ]),
  )
}

// FLAG: a project's products page without a working view of its own takes the studio's default view,
// which can be the grid: each test starts from AYON's default table
test.beforeEach(async ({ api, projectName }) => {
  await api.setWorkingViewSettings('versions', projectName, {})
})

test.describe('delete the last version of a product', () => {
  test('the product with no versions left can be deleted right after', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
    await api.createVersion(projectName, { productId: render.id, version: 1 })
    const products = new ProductsPage(page)
    await products.goto(projectName)

    await products.cell('renderMain - v001', 'name').click({ button: 'right' })
    await menuItem(page, 'Delete version (v001)').click()
    const versionConfirm = dialog(page, 'version "v001"')
    await versionConfirm.getByTestId('delete-confirm-name-input').fill('v001')
    await versionConfirm.getByTestId('delete-confirm-submit').click()

    const productConfirm = dialog(page, 'product "renderMain"')
    await expect(productConfirm).toContainText(
      'Product "renderMain" in "sh010" has no versions left',
    )
    await productConfirm.getByTestId('delete-confirm-name-input').fill('renderMain')
    await productConfirm.getByTestId('delete-confirm-submit').click()

    await expect.poll(productVersions(api, projectName, [render.id])).toEqual({})
    await expect(products.row('renderMain')).toBeHidden()
  })

  test('only products with no versions left on the server are offered', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const single = await api.createProduct(projectName, { folderId: shot.id, name: 'renderSingle' })
    const singleV1 = await api.createVersion(projectName, { productId: single.id, version: 1 })
    const two = await api.createProduct(projectName, { folderId: shot.id, name: 'renderTwo' })
    const twoV1 = await api.createVersion(projectName, { productId: two.id, version: 1 })
    const twoV2 = await api.createVersion(projectName, { productId: two.id, version: 2 })
    // the filter hides renderTwo v001: the page shows v002 as if it were the only version
    for (const version of [singleV1, twoV2]) {
      await api.createRepresentation(projectName, {
        versionId: version.id,
        name: 'beauty',
        files: [`{root[work]}/${projectName}/${version.id}.exr`],
      })
    }
    await api.setWorkingViewSettings('versions', projectName, {
      filter: {
        conditions: [{ key: 'representation_name', value: '%beauty%', operator: 'like' }],
      },
    })
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await expect(products.row('renderTwo - v002')).toBeVisible()
    await expect(products.row('renderTwo - v001')).toBeHidden()

    await products.cell('renderSingle - v001', 'name').click()
    await products.cell('renderTwo - v002', 'name').click({ modifiers: ['ControlOrMeta'] })
    await products.cell('renderTwo - v002', 'name').click({ button: 'right' })
    await menuItem(page, 'Delete 2 versions').click()
    const versionsConfirm = dialog(page, '2 versions')
    await versionsConfirm.getByTestId('delete-confirm-count-version').fill('2')
    await versionsConfirm.getByTestId('delete-confirm-submit').click()

    const productConfirm = dialog(page, 'product "renderSingle"')
    await expect(productConfirm).toContainText(
      'Product "renderSingle" in "sh010" has no versions left',
    )
    await productConfirm.getByTestId('delete-confirm-name-input').fill('renderSingle')
    await productConfirm.getByTestId('delete-confirm-submit').click()

    await expect
      .poll(productVersions(api, projectName, [single.id, two.id]))
      .toEqual({ [two.id]: [twoV1.id] })
  })
})
