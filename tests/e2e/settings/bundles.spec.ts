import type { Page } from '@playwright/test'
import { compareBuild } from 'semver'
import { expect, test } from '../fixtures'
import { expectRowSelection, menuItem, switchBody, toast, uniqueName } from '@ynput/ayon-e2e'
import type { AyonApi, Bundle } from '../support/api'

type Addon = { name: string; title: string; addonType: string; versions: Record<string, unknown> }

const latest = (versions: string[]) => [...versions].sort((a, b) => compareBuild(b, a))[0]

const listAddons = async (api: AyonApi): Promise<Addon[]> => (await api.get('/api/addons')).addons

const addonRow = (page: Page, title: string) =>
  page
    .locator('.addons-table')
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: title, exact: true }) })

// FLAG: the bundle form's labels are not associated with their fields
const fieldRow = (page: Page, label: string) =>
  page.locator('div:has(> .field)').filter({ has: page.getByText(label, { exact: true }) })

test.describe('bundles', () => {
  // bundles are studio wide, so every bundle a test saves is deleted after it
  const created: string[] = []
  test.afterEach(async ({ api }) => {
    for (const name of created.splice(0)) await api.deleteBundle(name)
  })

  test('duplicate a bundle that is not selected from its context menu', async ({ page, api }) => {
    const { bundles } = await api.get('/api/bundles')
    // the duplicate is named after its source, so the two names must not share a prefix
    const prefix = (name: string) => name.replace(/\d+$/, '')
    const names: string[] = bundles
      .filter((b: any) => !b.isArchived && !b.isDev && !b.isProject)
      .map((b: any) => b.name)
    const pair = names
      .flatMap((a) => names.map((b) => [a, b]))
      .find(([a, b]) => !prefix(a).startsWith(prefix(b)) && !prefix(b).startsWith(prefix(a)))
    test.skip(!pair, 'needs two bundles with different name prefixes')
    const [selectedName, otherName] = pair!

    await page.goto('/settings/bundles')
    const bundleRow = (name: string) =>
      page
        .locator('.bundles-table')
        .getByRole('row')
        .filter({ has: page.getByRole('cell', { name, exact: true }) })
    const selected = bundleRow(selectedName)
    const other = bundleRow(otherName)
    await selected.click()
    await expectRowSelection([selected])

    await other.click({ button: 'right' })

    await expect(menuItem(page, 'Duplicate and edit')).toBeVisible()
    await expectRowSelection([selected], [other])
    await menuItem(page, 'Duplicate and edit').click()
    const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    // the copy's number goes up (studio-01 -> studio-02), a name without one gets it (studio -> studio-01)
    const copyName = /-\d+$/.test(otherName)
      ? new RegExp(`^${escape(prefix(otherName))}\\d+$`)
      : new RegExp(`^${escape(otherName)}-\\d+$`)
    const bundleName = page.getByLabel('Bundle name')
    await expect(bundleName).toHaveValue(copyName)
    await expect(bundleName).not.toHaveValue(otherName)
  })

  test('a saved bundle shows its compatibility check', async ({ page }) => {
    // bundles are studio wide, so only the page sees a made up saved bundle and a failing check
    const name = 'e2e_saved_bundle'
    await page.route(
      (url) => url.pathname === '/api/bundles',
      async (route) => {
        if (route.request().method() !== 'GET') return route.continue()
        const response = await route.fetch()
        const data = await response.json()
        data.bundles = [...data.bundles, { name, addons: {}, createdAt: new Date().toISOString() }]
        await route.fulfill({ response, json: data })
      },
    )
    await page.route('**/api/bundles/check', (route) =>
      route.fulfill({
        json: {
          success: false,
          issues: [{ severity: 'error', addon: 'core', message: 'Requires a newer launcher' }],
        },
      }),
    )

    await page.goto(`/settings/bundles?bundle=${name}`)

    await expect(page.getByText('Bundle has unresolved compatibility errors')).toBeVisible()
    await expect(page.getByText('core: Requires a newer launcher')).toBeVisible()
  })

  test('create a bundle', async ({ page, api }) => {
    // a new bundle starts with the latest version of every addon, which the server must accept
    const addons = Object.fromEntries(
      (await listAddons(api))
        .filter((a) => Object.keys(a.versions).length)
        .map((a) => [a.name, latest(Object.keys(a.versions))]),
    )
    const installers: { version: string }[] = (await api.get('/api/desktop/installers')).installers
    const installerVersion = latest([...new Set(installers.map((i) => i.version))]) ?? null
    test.skip(
      !(await api.isBundleValid({ addons, installerVersion })),
      'the latest addon versions and launcher must make a valid bundle',
    )
    const name = uniqueName('bundle')
    created.push(name)

    await page.goto('/settings/bundles')
    await page.getByRole('button', { name: /Add bundle/ }).click()
    await page.getByLabel('Bundle name').fill(name)
    if (installerVersion) {
      await fieldRow(page, 'Launcher version').locator('.dropdown').click()
      await page.getByTestId(`installer-option-${installerVersion}`).click()
    }
    // in developer mode a new bundle starts as a dev bundle
    const devBundle = fieldRow(page, 'Dev bundle')
    if ((await devBundle.count()) && (await devBundle.locator('input').isChecked())) {
      await switchBody(devBundle).click()
      await expect(devBundle.locator('input')).not.toBeChecked()
    }
    const description = page.locator('.block-shortcuts [contenteditable="true"]')
    await description.click()
    await description.pressSequentially('Created by the e2e tests')
    await page.getByRole('button', { name: /Create new bundle/ }).click()

    await expect(toast(page, 'Bundle created')).toBeVisible()
    // the saved bundle opens
    await expect(page.getByText('Bundle addons', { exact: true })).toBeVisible()
    await expect(
      page.locator('.bundles-table').getByRole('cell', { name, exact: true }),
    ).toBeVisible()
    const saved = await api.getBundle(name)
    expect(saved?.addons).toEqual(addons)
    expect(saved?.installerVersion ?? null).toBe(installerVersion)
    expect(saved?.isDev).toBeFalsy()
    expect(saved?.description).toContain('Created by the e2e tests')
  })

  /** Saves a copy of the production bundle, or skips the test without one the server accepts */
  const saveProductionCopy = async (
    api: AyonApi,
  ): Promise<{ name: string; production: Bundle }> => {
    const production = (await api.listBundles()).find((b) => b.isProduction)
    test.skip(!production, 'needs a production bundle')
    const copy = { addons: production!.addons, installerVersion: production!.installerVersion }
    test.skip(!(await api.isBundleValid(copy)), 'the production bundle must be valid')
    const name = uniqueName('bundle')
    created.push(name)
    await api.createBundle({ name, ...copy })
    return { name, production: production! }
  }

  test('change a server addon version of a saved bundle', async ({ page, api }) => {
    const { name, production } = await saveProductionCopy(api)
    // a server addon of the production bundle with another version the server accepts
    let change: { addon: Addon; version: string } | undefined
    for (const addon of await listAddons(api)) {
      const current = production.addons[addon.name]
      if (addon.addonType !== 'server' || !current) continue
      for (const version of Object.keys(addon.versions)) {
        if (version === current) continue
        const addons = { ...production.addons, [addon.name]: version }
        if (await api.isBundleValid({ addons, installerVersion: production.installerVersion })) {
          change = { addon, version }
          break
        }
      }
      if (change) break
    }
    test.skip(!change, 'needs a server addon with a second version in the production bundle')
    const { addon, version } = change!

    await page.goto(`/settings/bundles?bundle=${name}`)
    const versionSelect = addonRow(page, addon.title).locator('.dropdown')
    await versionSelect.click()
    await page.locator('.options li').getByText(version, { exact: true }).click()

    await expect(toast(page, `Bundle addon updated ${addon.name}: ${version}`)).toBeVisible()
    expect((await api.getBundle(name))?.addons[addon.name]).toBe(version)
    await page.reload()
    await expect(versionSelect.getByText(version, { exact: true })).toBeVisible()
  })

  test('edit the description of a saved bundle', async ({ page, api }) => {
    const { name } = await saveProductionCopy(api)

    await page.goto(`/settings/bundles?bundle=${name}`)
    const description = page.locator('.description-editor')
    await description.click()
    const editor = description.locator('[contenteditable="true"]')
    await expect(editor).toBeFocused()
    await editor.pressSequentially('Edited by the e2e tests')
    await page.getByRole('button', { name: 'Save', exact: true }).click()

    await expect
      .poll(async () => (await api.getBundle(name))?.description)
      .toContain('Edited by the e2e tests')
    await page.reload()
    await expect(page.locator('.description-editor')).toContainText('Edited by the e2e tests')
  })
})
