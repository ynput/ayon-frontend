import { expect, test } from '../fixtures'
import { dialog, expectRowSelection, menuItem } from '@ynput/ayon-e2e'

test.describe('addon settings', () => {
  test('the addon list menu opens its dialogs for the right-clicked addon', async ({
    page,
    api,
  }) => {
    await page.goto('/settings/studio')
    const list = page.locator('.addon-list-table')
    await expect(list).not.toHaveClass(/\bloading\b/)
    const rows = await list
      .locator('tbody tr')
      .evaluateAll((trs) =>
        trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent!.trim())),
      )
    test.skip(rows.length < 2, 'the production bundle needs two addons with settings')
    const [[selectedTitle], [otherTitle, otherVersion]] = rows
    const { addons } = await api.get('/api/addons')
    const otherName = addons.find((a: any) => a.title === otherTitle).name
    const addonRow = (title: string) =>
      list.getByRole('row').filter({ has: page.getByRole('cell', { name: title, exact: true }) })
    const selected = addonRow(selectedTitle)
    const other = addonRow(otherTitle)

    // the dialogs read the selection, so opening one selects the right-clicked addon
    await selected.click()
    await other.click({ button: 'right' })
    await expect(menuItem(page, 'Low-level editor')).toBeVisible()
    await expectRowSelection([selected], [other])
    await menuItem(page, 'Low-level editor').click()

    const rawEditor = dialog(page, `${otherName} ${otherVersion} production raw settings`)
    await expect(rawEditor).toBeVisible()
    await rawEditor.getByRole('button', { name: 'close', exact: true }).click()
    await expect(rawEditor).toBeHidden()
    await expectRowSelection([other], [selected])

    await selected.click()
    await expectRowSelection([selected], [other])
    await other.click({ button: 'right' })
    await expect(menuItem(page, 'Copy settings from...')).toBeVisible()
    await expectRowSelection([selected], [other])
    await menuItem(page, 'Copy settings from...').click()

    const copySettings = dialog(page, 'Copy production settings from...')
    await expect(copySettings).toContainText(`${otherTitle} ${otherVersion}`)
    await expect(copySettings).not.toContainText(selectedTitle)
    await copySettings.getByRole('button', { name: 'close', exact: true }).click()
    await expect(copySettings).toBeHidden()
    await expectRowSelection([other], [selected])
  })

  test('the changes panel shows the whole revert button of an unsaved change', async ({ page }) => {
    await page.goto('/settings/studio')
    const list = page.locator('.addon-list-table')
    await expect(list).not.toHaveClass(/\bloading\b/)
    const core = list
      .getByRole('row')
      .filter({ has: page.getByRole('cell', { name: 'Core', exact: true }) })
    test.skip(!(await core.count()), 'the production bundle needs the core addon')
    await core.click()

    // the change is never saved
    const field = page.locator('[data-fieldid="root_studio_name"] input')
    await field.click()
    await page.keyboard.press('End')
    await page.keyboard.type('x')
    await page.keyboard.press('Tab')

    const changes = page.locator('.p-treetable')
    const revert = changes.getByRole('button', { name: 'delete', exact: true })
    await expect(revert).toBeVisible()
    const changesBox = (await changes.boundingBox())!
    const revertBox = (await revert.boundingBox())!
    expect(revertBox.x + revertBox.width).toBeLessThanOrEqual(changesBox.x + changesBox.width)
  })

  test('the addon list shows why it could not be loaded', async ({ page }) => {
    // bundles are never changed: the page alone gets the error answers
    let detail = ''
    await page.route(
      (url) => url.pathname === '/api/settings',
      (route) => route.fulfill({ status: 404, json: { code: 404, detail } }),
    )
    const noBundle = page.getByRole('heading', { name: /^No bundle set to/ })

    detail = 'Project bundle __project__demo__production not found'
    await page.goto('/settings/studio')
    await expect(page.getByRole('heading', { name: detail })).toBeVisible()
    await expect(noBundle).toHaveCount(0)

    // only a missing studio bundle reads as one
    detail = 'Bundle not found'
    await page.reload()
    await expect(page.getByRole('heading', { name: 'No bundle set to production' })).toBeVisible()
  })

  test('the settings search takes special characters as text and says when nothing matches', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto('/settings/studio')
    const list = page.locator('.addon-list-table')
    await expect(list).not.toHaveClass(/\bloading\b/)
    const core = list
      .getByRole('row')
      .filter({ has: page.getByRole('cell', { name: 'Core', exact: true }) })
    test.skip(!(await core.count()), 'the production bundle needs the core addon')
    await core.click()

    const panel = page.locator('[data-addon-settings="core"]')
    const studioCode = panel.locator('[data-schema-id="root_studio_code"]')
    const interval = panel.locator('[data-schema-id="root_update_check_interval"]')
    await expect(studioCode).toBeVisible()
    test.skip(!(await interval.count()), 'core needs the "Update check interval (minutes)" setting')
    const search = page.getByPlaceholder('Search and filter settings')
    const noResults = page.getByText('No settings found for the current search')

    // "(" and "+" are not regular expression syntax here
    await search.fill('interval (minutes')
    await expect(interval).toBeVisible()
    await expect(studioCode).toBeHidden()

    await search.fill('no such setting +')
    await expect(noResults).toBeVisible()

    await search.fill('')
    await expect(noResults).toBeHidden()
    await expect(studioCode).toBeVisible()
    expect(errors).toEqual([])
  })
})
