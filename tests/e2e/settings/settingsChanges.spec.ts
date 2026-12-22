import type { Page } from '@playwright/test'
import { menuItem } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { SettingsEditor } from '../pages/SettingsEditor'

// The addons and their settings are made up for the page only, and nothing is saved: the test needs
// no addon in the bundle and never changes studio settings.
const VERSION = '1.0.0'
const ADDONS = {
  e2e_camera: { title: 'Camera addon', settings: ['lens', 'sensor'] },
  e2e_delivery: { title: 'Delivery addon', settings: ['codec', 'container'] },
}

const mockAddons = async (page: Page) => {
  const valuesOf = (names: string[]) => Object.fromEntries(names.map((name) => [name, 'saved']))
  await page.route(
    (url) => url.pathname === '/api/settings',
    async (route) => {
      const response = await route.fetch()
      const addons = Object.entries(ADDONS).map(([name, { title, settings }]) => ({
        name,
        title,
        version: VERSION,
        hasSettings: true,
        hasProjectSettings: false,
        hasSiteSettings: false,
        hasProjectSiteSettings: false,
        settings: valuesOf(settings),
        siteSettings: {},
        isBroken: false,
        isProjectBundle: false,
      }))
      await route.fulfill({ json: { bundleName: 'e2e', ...(await response.json()), addons } })
    },
  )
  for (const [name, { title, settings }] of Object.entries(ADDONS)) {
    const answers = {
      schema: {
        title: `${title} ${VERSION}`,
        type: 'object',
        isgroup: false,
        properties: Object.fromEntries(
          settings.map((key) => [key, { title: key, type: 'string', scope: ['studio'] }]),
        ),
      },
      settings: valuesOf(settings),
      overrides: {},
    }
    for (const [part, json] of Object.entries(answers)) {
      await page.route(
        (url) => url.pathname === `/api/addons/${name}/${VERSION}/${part}`,
        (route) => route.fulfill({ json }),
      )
    }
  }
}

test.describe('unsaved changes of the settings', () => {
  test('close an addon, go to a setting and revert changes', async ({ page }) => {
    await mockAddons(page)
    await page.goto('/settings/studio')
    const addon = (title: string) =>
      page.getByRole('grid', { name: 'Addons' }).getByRole('row').filter({ hasText: title })
    const editor = new SettingsEditor(page)
    // a change is listed by its path, below a row with its addon's name
    const change = (name: string) =>
      page.getByRole('row').filter({ has: page.getByText(name, { exact: true }) })
    const cameraChanges = page.getByRole('row').filter({ hasText: `e2e_camera ${VERSION}` })

    await addon('Camera addon').click()
    await addon('Delivery addon').click({ modifiers: ['ControlOrMeta'] })
    await editor.fillText('root_lens', 'edited')
    await expect(change('lens')).toBeVisible()
    await editor.fillText('root_codec', 'edited')
    await expect(change('codec')).toBeVisible()

    // a closed addon stays closed when it gets another change
    await cameraChanges.click()
    await expect(change('lens')).toBeHidden()
    await editor.fillText('root_sensor', 'edited')
    await editor.fillText('root_container', 'edited')
    await expect(change('container')).toBeVisible()
    await expect(change('lens')).toBeHidden()
    await expect(change('sensor')).toBeHidden()
    await cameraChanges.click()
    await expect(change('lens')).toBeVisible()
    await expect(change('sensor')).toBeVisible()

    // a click on a change opens its addon again
    await addon('Delivery addon').click()
    await expect(editor.field('root_lens')).toBeHidden()
    await change('lens').click()
    await expect(editor.textbox('root_lens')).toHaveValue('edited')

    await change('codec').getByRole('button', { name: 'delete', exact: true }).click()
    await expect(change('codec')).toBeHidden()
    await expect(change('container')).toBeVisible()
    await expect(editor.textbox('root_codec')).toHaveValue('saved')
    await expect(editor.textbox('root_container')).toHaveValue('edited')

    await change('sensor').click({ modifiers: ['ControlOrMeta'] })
    await change('sensor').click({ button: 'right' })
    await menuItem(page, 'Clear selected').click()
    await expect(cameraChanges).toBeHidden()
    await expect(change('container')).toBeVisible()
    await expect(editor.textbox('root_lens')).toHaveValue('saved')
    await expect(editor.textbox('root_sensor')).toHaveValue('saved')
  })
})
