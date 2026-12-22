import { dialog, menuItem, toast } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { DetailsPanel } from '../pages/DetailsPanel'
import { ProductsPage } from '../pages/ProductsPage'

test.describe('upload a version', () => {
  test('the next version of a product keeps the task of the last one', async ({
    page,
    api,
    projectName,
  }) => {
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const task = await api.createTask(projectName, { folderId: folder.id, name: 'comp' })
    const product = await api.createProduct(projectName, {
      folderId: folder.id,
      name: 'renderMain',
    })
    await api.createVersion(projectName, { productId: product.id, version: 1, taskId: task.id })
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openDetails('renderMain - v001')
    const panel = new DetailsPanel(page)
    await panel.expectOpenFor('renderMain')
    await panel.openMoreMenu()
    await menuItem(page, 'Upload version').click()

    const upload = dialog(page, 'Create new version')
    await expect(upload.getByLabel('Version Number')).toHaveValue('2')
    await expect(upload.getByRole('button', { name: 'sh010 / comp' })).toBeVisible()
    await upload.getByRole('button', { name: 'Create v002' }).click()

    await expect(toast(page, 'Created new version')).toBeVisible()
    await expect(products.row('renderMain - v002')).toBeVisible()
    const { project } = await api.graphql(
      `query Versions($project: String!) {
        project(name: $project) { versions { edges { node { version productId taskId } } } }
      }`,
      { project: projectName },
    )
    expect(project.versions.edges.map((e: any) => e.node)).toContainEqual({
      version: 2,
      productId: product.id,
      taskId: task.id,
    })
  })
})
