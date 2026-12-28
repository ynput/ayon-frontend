import { expect, test } from './restrictedUser'
import { dialog, signInAs, toast } from '@ynput/ayon-e2e'
import { AyonApi } from '../support/api'
import { confirmDeleteCounts, OverviewPage } from '../pages/OverviewPage'

const createShotWithProduct = async (api: AyonApi, projectName: string) => {
  const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  const product = await api.createProduct(projectName, { folderId: folder.id, name: 'renderMain' })
  await api.createVersion(projectName, { productId: product.id, version: 1 })
  return { folder, product }
}

const waitForForceDelete = async (
  api: AyonApi,
  userName: string,
  projectName: string,
  on: boolean,
) =>
  expect
    .poll(async () => {
      const effective = await api.get(`/api/users/${userName}/permissions/${projectName}`)
      return !!effective.project?.force_delete
    })
    .toBe(on)

test.describe('permissions: force delete folders', () => {
  test('without "Allow force delete folders" a folder with products is not deleted', async ({
    api,
    projectName,
    restrictedUser,
    browser,
  }) => {
    const user = await restrictedUser({ project: { force_delete: false } })
    await waitForForceDelete(api, user.name, projectName, false)
    const { folder, product } = await createShotWithProduct(api, projectName)
    const { context, page } = await signInAs(browser, user.name, user.password)
    try {
      const overview = new OverviewPage(page)
      await overview.goto(projectName)
      await overview.selectRow('sh010')
      await overview.rowMenu('sh010', 'Delete')

      await expect(
        toast(
          page,
          'Folder "sh010" contains products. Ask a manager to enable "Allow force delete folders" for your access group.',
        ),
      ).toBeVisible()
      await expect(dialog(page, /^Delete forever/)).toHaveCount(0)
      await expect(overview.row('sh010')).toBeVisible()
      expect((await api.getFolder(projectName, folder.id)).name).toBe('sh010')
      expect((await api.get(`/api/projects/${projectName}/products/${product.id}`)).name).toBe(
        'renderMain',
      )
    } finally {
      await context.close()
    }
  })

  test('with "Allow force delete folders" a folder with products is force deleted', async ({
    api,
    projectName,
    restrictedUser,
    browser,
  }) => {
    const user = await restrictedUser({ project: { force_delete: true } })
    await waitForForceDelete(api, user.name, projectName, true)
    const { folder } = await createShotWithProduct(api, projectName)
    const { context, page } = await signInAs(browser, user.name, user.password)
    try {
      const overview = new OverviewPage(page)
      await overview.goto(projectName)
      await overview.selectRow('sh010')
      await overview.rowMenu('sh010', 'Delete')
      await confirmDeleteCounts(page, /^Delete forever/, { folder: 1, product: 1, version: 1 })

      const force = dialog(page, /^Force delete/)
      await expect(force).toBeVisible()
      await force.getByTestId('delete-confirm-name-input').fill('force delete')
      await force.getByTestId('delete-confirm-submit').click()

      await expect(overview.row('sh010')).toBeHidden()
      await expect
        .poll(async () => (await api.listFolders(projectName)).map((f) => f.id))
        .not.toContain(folder.id)
    } finally {
      await context.close()
    }
  })
})
