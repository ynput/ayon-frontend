import { expect, test } from '../fixtures'
import { dialog, expectRowSelection, menuItem, toast } from '@ynput/ayon-e2e'
import { SettingsEditor } from '../pages/SettingsEditor'
import { requireAddon } from '../support/addons'

test.describe('addon settings', () => {
  test('settings whose schema loads last show the saved values and save', async ({
    page,
    api,
    projectName,
  }) => {
    const version = await requireAddon(api, 'core')
    const environments = JSON.stringify({ E2E_SETTINGS: projectName })
    await api.updateProjectAddonSettings('core', version, projectName, (settings) => ({
      ...settings,
      update_check_interval: 42,
      project_environments: environments,
    }))

    // the schema answers after the settings and their overrides
    let release!: () => void
    const released = new Promise<void>((resolve) => (release = resolve))
    await page.route(`**/api/addons/core/${version}/schema/${projectName}*`, async (route) => {
      const response = await route.fetch()
      await released
      await route.fulfill({ response })
    })
    const answered = async (part: string) => {
      const path = `/api/addons/core/${version}/${part}/${projectName}`
      const response = await page.waitForResponse((r) => new URL(r.url()).pathname === path)
      await response.finished()
    }

    await page.goto(`/manageProjects/projectSettings?project=${projectName}`)
    const core = page
      .locator('.addon-list-table')
      .getByRole('row')
      .filter({ has: page.getByRole('cell', { name: 'Core', exact: true }) })
    await Promise.all([answered('settings'), answered('overrides'), core.click()])
    release()
    const editor = new SettingsEditor(page)
    await editor.expandSection(editor.section('root'))
    const interval = editor.field('root_update_check_interval').getByRole('spinbutton')
    await expect(interval).toHaveValue('42')

    await interval.fill('43')
    await interval.blur()
    await page.getByRole('button', { name: 'Save Changes' }).click()
    await expect(toast(page, 'Settings saved')).toBeVisible()
    const saved = await api.getAddonSettings('core', version, projectName)
    expect(saved.update_check_interval).toBe(43)
    expect(saved.project_environments).toBe(environments)
  })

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
})
