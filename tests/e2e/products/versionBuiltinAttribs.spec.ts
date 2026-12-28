import { Page } from '@playwright/test'
import { confirmDialog, signInAs } from '@ynput/ayon-e2e'
import { expect, test } from '../permissions/restrictedUser'
import { apiAs, AyonApi } from '../support/api'
import { DetailsPanel } from '../pages/DetailsPanel'
import { ListsPage } from '../pages/ListsPage'
import { ProductsPage } from '../pages/ProductsPage'
import { answerConfirm, expectConfirm } from '../support/confirm'

const seedVersions = async (
  api: AyonApi,
  projectName: string,
  fps: number[],
  columns = ['name', 'attrib_fps'],
) => {
  const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  const product = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
  const versions = []
  for (const [index, value] of fps.entries()) {
    versions.push(
      await api.createVersion(projectName, {
        productId: product.id,
        version: index + 1,
        attrib: { fps: value },
      }),
    )
  }
  await api.setWorkingViewColumns('versions', projectName, columns)
  return versions
}

const versionFps = async (api: AyonApi, projectName: string, id: string) =>
  (await api.getVersion(projectName, id)).attrib.fps

const warning = (page: Page) =>
  confirmDialog(page).filter({ hasText: 'Change published version data?' })

test.describe('version built-in attributes', () => {
  test('an admin cancels the warning and the version keeps its fps', async ({
    page,
    api,
    projectName,
  }) => {
    const [v1] = await seedVersions(api, projectName, [24], ['name', 'attrib_fps', 'status'])
    const products = new ProductsPage(page)
    await products.goto(projectName)

    await products.typeInCell('renderMain - v001', 'attrib_fps', '48')

    await expect(warning(page)).toContainText(/FPS.*on 1 version\b/)
    await warning(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(warning(page)).toBeHidden()
    await page.keyboard.press('Escape')
    // a later edit that does save shows the cancelled one is not still on its way
    await products.setEnumCell('renderMain - v001', 'status', 'Approved')
    await expect
      .poll(async () => (await api.getVersion(projectName, v1.id)).status)
      .toBe('Approved')
    await expect(products.cell('renderMain - v001', 'attrib_fps')).toHaveText('24')
    expect(await versionFps(api, projectName, v1.id)).toBe(24)
  })

  test('an admin confirms the warning and the version fps changes', async ({
    page,
    api,
    projectName,
  }) => {
    const [v1] = await seedVersions(api, projectName, [24])
    const products = new ProductsPage(page)
    await products.goto(projectName)

    // closing the warning is no answer, and the next edit asks again
    for (const closeWith of ['Escape', 'close']) {
      await products.typeInCell('renderMain - v001', 'attrib_fps', '48')
      await expectConfirm(page, {
        header: 'Change published version data?',
        message: 'can break loaders and the pipeline',
        cancel: 'Cancel',
        confirm: 'Change',
      })
      await answerConfirm(page, closeWith)
      await expect(products.cell('renderMain - v001', 'attrib_fps')).toHaveText('24')
      expect(await versionFps(api, projectName, v1.id)).toBe(24)
    }

    await products.typeInCell('renderMain - v001', 'attrib_fps', '48')
    await answerConfirm(page, 'Change')

    await expect(products.cell('renderMain - v001', 'attrib_fps')).toHaveText('48')
    await expect.poll(() => versionFps(api, projectName, v1.id)).toBe(48)
  })

  test.describe('paste', () => {
    test.beforeEach(async ({ context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    })

    test('pasting into two versions asks once', async ({ page, api, projectName }) => {
      const [source, second, third] = await seedVersions(api, projectName, [60, 24, 24])
      const products = new ProductsPage(page)
      await products.goto(projectName)

      await products.clickCell('renderMain - v001', 'attrib_fps')
      await page.keyboard.press('ControlOrMeta+c')
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('60\n')
      await products.clickCell('renderMain - v002', 'attrib_fps')
      await products.clickCell('renderMain - v003', 'attrib_fps', { shift: true })
      await page.keyboard.press('ControlOrMeta+v')

      await expect(confirmDialog(page)).toHaveCount(1)
      await expect(warning(page)).toContainText('on 2 versions')
      await answerConfirm(page, 'Cancel')
      expect(await versionFps(api, projectName, second.id)).toBe(24)
      expect(await versionFps(api, projectName, third.id)).toBe(24)

      // the cells are still selected
      await page.keyboard.press('ControlOrMeta+v')
      await warning(page).getByRole('button', { name: 'Change' }).click()
      await expect
        .poll(() =>
          Promise.all([source, second, third].map((v) => versionFps(api, projectName, v.id))),
        )
        .toEqual([60, 60, 60])
      await expect(confirmDialog(page)).toHaveCount(0)
    })
  })

  test('editing a version description needs no warning', async ({ page, api, projectName }) => {
    const [v1] = await seedVersions(api, projectName, [24], ['name', 'attrib_description'])
    const products = new ProductsPage(page)
    await products.goto(projectName)
    // text cells edit in a markdown editor that opens in a popover outside the cell
    const editor = page.locator('.md-content[contenteditable="true"]')

    await products.cell('renderMain - v001', 'attrib_description').dblclick()
    await expect(editor).toBeFocused()
    await page.keyboard.type('Warmer grade for the client')
    await page.keyboard.press('Enter')

    await expect
      .poll(async () => (await api.getVersion(projectName, v1.id)).attrib.description)
      .toBe('Warmer grade for the client')
    await expect(confirmDialog(page)).toHaveCount(0)
  })

  test('an admin changes fps in the details panel only after the warning', async ({
    page,
    api,
    projectName,
  }) => {
    const [v1] = await seedVersions(api, projectName, [24])
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openDetails('renderMain - v001')
    const panel = new DetailsPanel(page)
    await panel.expectOpenFor('v001')
    await panel.openTab('details')

    await panel.typeAttribute('FPS', '48')
    await expect(warning(page)).toContainText(/FPS.*on 1 version\b/)
    await warning(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(warning(page)).toBeHidden()
    await expect(panel.attribute('FPS')).toHaveText('24')
    expect(await versionFps(api, projectName, v1.id)).toBe(24)

    await panel.typeAttribute('FPS', '48')
    await warning(page).getByRole('button', { name: 'Change' }).click()

    await expect(panel.attribute('FPS')).toHaveText('48')
    await expect.poll(() => versionFps(api, projectName, v1.id)).toBe(48)
  })

  test('a user who is not an admin cannot edit version built-in attributes', async ({
    api,
    projectName,
    restrictedUser,
    browser,
  }, testInfo) => {
    const user = await restrictedUser({
      attrib_write: { enabled: true, attributes: ['fps'], fields: ['status'] },
    })
    const [v1] = await seedVersions(api, projectName, [24], [])
    const userApi = await apiAs(testInfo, user.name, user.password)
    await userApi.setWorkingViewColumns('versions', projectName, ['name', 'attrib_fps'])
    const { context, page } = await signInAs(browser, user.name, user.password)
    try {
      const products = new ProductsPage(page)
      await products.goto(projectName)
      const fps = products.cell('renderMain - v001', 'attrib_fps')
      await expect(fps).toHaveText('24')

      await fps.dblclick()

      // FLAG: editability is only exposed as the `editable` / `readonly` class of the cell widget
      await expect(fps.locator('.readonly')).toBeVisible()
      await expect(fps.locator('input')).toHaveCount(0)
      await expect(confirmDialog(page)).toHaveCount(0)
      expect(await versionFps(api, projectName, v1.id)).toBe(24)
    } finally {
      await userApi.dispose()
      await context.close()
    }
  })

  test('an admin editing fps of a version in a list gets the warning', async ({
    page,
    api,
    projectName,
  }) => {
    const [v1] = await seedVersions(api, projectName, [24])
    const listId = await api.createEntityList(projectName, {
      label: 'Dailies versions',
      entityType: 'version',
    })
    await api.addEntityListItem(projectName, listId, v1.id)
    await api.setWorkingViewColumns('lists', projectName, ['name', 'attrib_fps'])
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.openList('Dailies versions')

    await lists.typeInItemCell(lists.itemCell('v001', 'attrib_fps'), '48')

    await expect(warning(page)).toContainText(/FPS.*on 1 version\b/)
    await warning(page).getByRole('button', { name: 'Change' }).click()
    await expect.poll(() => versionFps(api, projectName, v1.id)).toBe(48)
  })
})
