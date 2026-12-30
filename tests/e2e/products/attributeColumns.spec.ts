import { expect, test } from '../fixtures'
import { ProductsPage } from '../pages/ProductsPage'

// The rows load only the attributes of the shown columns (the folder's only with a folder
// attribute column): a column shown later is filled in for the rows already loaded
test.describe('products attribute columns', () => {
  test('show hidden attribute columns of the versions and of their folder', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.updateFolder(projectName, shot.id, { attrib: { fps: 24 } })
    const render = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
    await api.createVersion(projectName, { productId: render.id, version: 1, attrib: { fps: 30 } })
    await api.createVersion(projectName, { productId: render.id, version: 2 })
    await api.setWorkingViewSettings('versions', projectName, {
      columns: [{ name: 'name', visible: true }],
    })
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await expect(products.nameCells()).toHaveCount(2)
    await expect(products.columnHeader('attrib_fps')).toBeHidden()

    await products.showColumn('FPS', 'Version attributes')

    await expect(products.cell('renderMain - v001', 'attrib_fps')).toHaveText('30')
    await expect(products.cell('renderMain - v002', 'attrib_fps')).toHaveText('')

    await products.showColumn('FPS', 'Folder fields', 'Folder attributes')

    await expect(products.cell('renderMain - v001', 'folder_attrib_fps')).toHaveText('24')
    await expect(products.cell('renderMain - v002', 'folder_attrib_fps')).toHaveText('24')
  })
})
