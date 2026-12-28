import { Locator } from '@playwright/test'
import { menuItem, toast } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { DetailsPanel } from '../pages/DetailsPanel'
import { OverviewPage } from '../pages/OverviewPage'
import { ProductsPage } from '../pages/ProductsPage'

const expectInsideWindow = async (menu: Locator) => {
  const { width, height } = menu.page().viewportSize()!
  const box = (await menu.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(width)
  expect(box.y + box.height).toBeLessThanOrEqual(height)
}

test.describe('context menu popup', () => {
  test('a sub-menu in the corner of the window stays inside it, and picking an item closes the menu', async ({
    page,
    context,
    api,
    projectName,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const product = await api.createProduct(projectName, { folderId: folder.id, name: 'plate' })
    const version = await api.createVersion(projectName, { productId: product.id })
    await api.createRepresentation(projectName, {
      versionId: version.id,
      name: 'exr',
      files: ['/shots/sh010/plate.exr'],
    })
    // a small window, where the file's row is next to the right and bottom edge
    const windowSize = { width: 1280, height: 600 }
    await page.setViewportSize(windowSize)
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openDetails('plate - v001')
    const panel = new DetailsPanel(page)
    await panel.openTab('files')
    const file = panel.root.getByRole('row', { name: /exr/ })
    await file.scrollIntoViewIfNeeded()
    const { x, y, width, height } = (await file.boundingBox())!

    await file.click({ button: 'right', position: { x: width - 5, y: height / 2 } })
    const menus = page.getByRole('menu')
    await expect(menus).toHaveCount(1)
    await expectInsideWindow(menus.first())
    // there was no room for it right of the pointer or below it
    const menu = (await menus.first().boundingBox())!
    expect(x + width - 5 + menu.width).toBeGreaterThan(windowSize.width)
    expect(y + height / 2 + menu.height).toBeGreaterThan(windowSize.height)

    await menuItem(page, 'Copy path').hover()
    await expect(menuItem(page, 'Copy Linux path')).toBeVisible()
    await expectInsideWindow(menus.last())

    await menuItem(page, 'Copy Linux path').click()
    await expect(toast(page, 'Copied To Clipboard: /shots/sh010/plate.exr')).toBeVisible()
    await expect(menus).toHaveCount(0)
  })

  test('a right-click on another row moves the menu to that row', async ({
    page,
    api,
    projectName,
  }) => {
    await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    const menu = page.getByRole('menu')
    const { width } = (await overview.nameCell('sh010').boundingBox())!

    await overview.nameCell('sh010').click({ button: 'right', position: { x: width - 10, y: 10 } })
    await expect(menu).toBeVisible()
    const before = (await menu.boundingBox())!
    // left of the open menu
    await overview.nameCell('sh020').click({ button: 'right', position: { x: 30, y: 10 } })

    await expect.poll(async () => (await menu.boundingBox())?.x).toBeLessThan(before.x)
    await expect(menu).toHaveCount(1)
    await menuItem(page, 'Show details').click()
    await new DetailsPanel(page).expectOpenFor('sh020')
  })

  test('Escape and a click outside close the menu', async ({ page, api, projectName }) => {
    await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.selectRow('sh010')
    const menu = page.getByRole('menu')

    await overview.nameCell('sh010').click({ button: 'right' })
    await expect(menu).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    // the Escape was the menu's: it did not clear the table's selection
    await expect(overview.nameCell('sh010')).toHaveClass(/selected/)

    await overview.nameCell('sh010').click({ button: 'right' })
    await expect(menu).toBeVisible()
    // the menu ignores clicks for a moment after it opens (macOS ctrl+click)
    await expect(async () => {
      await overview.nameCell('sh020').click({ position: { x: 30, y: 10 } })
      await expect(menu).toBeHidden({ timeout: 300 })
    }).toPass()
  })
})
