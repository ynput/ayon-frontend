import { expect, test } from '../fixtures'
import { toast } from '@ynput/ayon-e2e'
import { SettingsEditor } from '../pages/SettingsEditor'
import { requireAddon } from '../support/addons'

test.describe('addon settings loading', () => {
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
      .getByRole('grid', { name: 'Addons' })
      .getByRole('row')
      .filter({ has: page.getByRole('gridcell', { name: 'Core', exact: true }) })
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
})
