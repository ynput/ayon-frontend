import type { Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { expectRowSelection, toast } from '@ynput/ayon-e2e'
import { SettingsEditor } from '../pages/SettingsEditor'
import { Splitter } from '../pages/Splitter'

// Sites and their settings are the user's own machines: the page alone sees two made up sites and
// one addon, whose settings live here.

const SITE_SETTINGS = '/api/addons/e2e_tool/1.0.0/siteSettings'

const withSites = async (page: Page, folders: Record<string, string>) => {
  await page.route(
    (url) => url.pathname === '/api/info',
    async (route) => {
      const response = await route.fetch()
      const sites = Object.keys(folders).map((id) => ({ id, platform: 'linux', hostname: id }))
      await route.fulfill({ response, json: { ...(await response.json()), sites } })
    },
  )
  await page.route(
    (url) => url.pathname === '/api/settings',
    (route) =>
      route.fulfill({
        json: {
          bundleName: 'e2e',
          inheritedAddons: [],
          addons: [
            { name: 'e2e_tool', title: 'E2E tool', hasSiteSettings: true },
            { name: 'e2e_studio_only', title: 'E2E studio only', hasSiteSettings: false },
          ].map((addon) => ({ ...addon, version: '1.0.0', hasSettings: true, isBroken: false })),
        },
      }),
  )
  await page.route(
    (url) => url.pathname === `${SITE_SETTINGS}/schema`,
    (route) =>
      route.fulfill({
        json: {
          title: 'E2E tool',
          type: 'object',
          properties: {
            folder: {
              type: 'string',
              title: 'Work folder',
              default: '',
              scope: ['project', 'studio'],
            },
          },
        },
      }),
  )
  await page.route(
    (url) => url.pathname === SITE_SETTINGS,
    async (route) => {
      const site = new URL(route.request().url()).searchParams.get('site')!
      if (route.request().method() === 'PUT') folders[site] = route.request().postDataJSON().folder
      await route.fulfill({ json: { folder: folders[site] } })
    },
  )
}

const row = (page: Page, list: 'Addons' | 'Sites', name: string) =>
  page
    .getByRole('grid', { name: list })
    .getByRole('row')
    .filter({ has: page.getByText(name, { exact: true }) })

test.describe('site settings', () => {
  test('pick a site and an addon, and save the settings of that site', async ({ page }) => {
    const folders = { 'e2e-first': '/work/first', 'e2e-second': '/work/second' }
    await withSites(page, folders)
    const editor = new SettingsEditor(page)
    // each site has its own form, with its name in the title
    const form = (site: string) =>
      editor.section('root').filter({ has: page.getByRole('heading', { name: `(${site})` }) })
    const folder = (site: string) => form(site).getByRole('textbox')
    const save = page.getByRole('button', { name: 'Save changes' })
    await page.goto('/settings/site')
    await expect(page.getByText('Select a site to edit its settings')).toBeVisible()
    await expect(row(page, 'Addons', 'E2E tool')).toBeVisible()
    await expect(row(page, 'Addons', 'E2E studio only')).toBeHidden()

    await row(page, 'Sites', 'e2e-first').click()
    await expect(page.getByText('Select an addon to edit its settings')).toBeVisible()
    await row(page, 'Addons', 'E2E tool').click()
    await editor.expandSection(form('e2e-first'))
    await expect(folder('e2e-first')).toHaveValue('/work/first')
    await expect(form('e2e-second')).toBeHidden()

    await row(page, 'Sites', 'e2e-second').click({ modifiers: ['ControlOrMeta'] })
    await expectRowSelection([row(page, 'Sites', 'e2e-first'), row(page, 'Sites', 'e2e-second')])
    await editor.expandSection(form('e2e-second'))
    await expect(folder('e2e-second')).toHaveValue('/work/second')

    await expect(save).toBeDisabled()
    await folder('e2e-second').fill('/work/changed')
    await folder('e2e-second').blur()
    await save.click()
    await expect(toast(page, 'Site settings saved')).toBeVisible()
    await expect(save).toBeDisabled()
    expect(folders).toEqual({ 'e2e-first': '/work/first', 'e2e-second': '/work/changed' })
    await expect(folder('e2e-first')).toHaveValue('/work/first')
    await expect(folder('e2e-second')).toHaveValue('/work/changed')
  })

  test('search the sites, and the width of the lists is kept after a reload', async ({ page }) => {
    await withSites(page, { 'e2e-first': '', 'e2e-second': '' })
    await page.goto('/settings/site')
    const sites = page.locator('.table-list-header').filter({ hasText: 'Sites' })
    await sites.locator('[data-pin-id="search"]').click()
    await sites.getByPlaceholder('Search').fill('SECOND')
    await expect(row(page, 'Sites', 'e2e-second')).toBeVisible()
    await expect(row(page, 'Sites', 'e2e-first')).toBeHidden()

    const splitter = new Splitter(page, page.getByRole('grid', { name: 'Sites' }))
    const { first: width } = await splitter.widths()
    await splitter.drag(100)
    await expect.poll(async () => (await splitter.widths()).first).toBeGreaterThan(width + 50)
    const { first: dragged } = await splitter.widths()
    await page.reload()
    await expect.poll(async () => (await splitter.widths()).first).toBeCloseTo(dragged, 0)
  })
})
