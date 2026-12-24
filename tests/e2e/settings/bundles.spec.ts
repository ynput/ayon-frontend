import type { Locator, Page } from '@playwright/test'
import { compareBuild } from 'semver'
import { expect, test } from '../fixtures'
import { expectRowSelection, menuItem, switchBody, toast, uniqueName } from '@ynput/ayon-e2e'
import type { AyonApi, Bundle } from '../support/api'

type Addon = { name: string; title: string; addonType: string; versions: Record<string, unknown> }

const latest = (versions: string[]) => [...versions].sort((a, b) => compareBuild(b, a))[0]

const listAddons = async (api: AyonApi): Promise<Addon[]> => (await api.get('/api/addons')).addons

const addonRow = (page: Page, title: string) =>
  page
    .getByRole('grid', { name: 'Addons' })
    .getByRole('row')
    .filter({ has: page.getByRole('gridcell', { name: title, exact: true }) })

const bundleRow = (page: Page, name: string) =>
  page
    .getByRole('grid', { name: 'Bundles' })
    .getByRole('row')
    .filter({ has: page.getByText(name, { exact: true }) })

// FLAG: the bundle form's labels are not associated with their fields
const fieldRow = (page: Page, label: string) =>
  page.locator('div:has(> .field)').filter({ has: page.getByText(label, { exact: true }) })

const MADE_UP_ADDONS = Array.from({ length: 60 }, (_, i) => {
  const number = String(i + 1).padStart(2, '0')
  return {
    name: `e2e_addon_${number}`,
    title: `E2E addon ${number}`,
    addonType: 'server',
    versions: { '1.0.0': {}, '2.0.0': {} },
  }
})

/** Only the page sees these bundles, and the made up addons in place of the server's */
const withMadeUpBundles = async (
  page: Page,
  versions: Record<string, string>,
  details: Record<string, Partial<Bundle>> = {},
) => {
  await page.route(
    (url) => url.pathname === '/api/addons',
    async (route) => {
      const response = await route.fetch()
      await route.fulfill({
        response,
        json: { ...(await response.json()), addons: MADE_UP_ADDONS },
      })
    },
  )
  await page.route(
    (url) => url.pathname === '/api/bundles',
    async (route) => {
      if (route.request().method() !== 'GET') return route.abort()
      const response = await route.fetch()
      const data = await response.json()
      const bundles = Object.entries(versions).map(([name, version]) => ({
        name,
        createdAt: new Date().toISOString(),
        addons: Object.fromEntries(MADE_UP_ADDONS.map((addon) => [addon.name, version])),
        ...details[name],
      }))
      await route.fulfill({ response, json: { ...data, bundles: [...bundles, ...data.bundles] } })
    },
  )
}

test.describe('bundles', () => {
  // bundles are studio wide, so every bundle a test saves is deleted after it
  const created: string[] = []
  test.afterEach(async ({ page, api }) => {
    // the page asks again when another test saves a bundle, also while this one ends
    await page.unrouteAll({ behavior: 'ignoreErrors' })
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
    const selected = bundleRow(page, selectedName)
    const other = bundleRow(page, otherName)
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

  test('a version picked for several addons of a saved bundle is saved for all of them', async ({
    page,
  }) => {
    // bundles are studio wide, so only the page sees the made up bundle and addons, and the save
    const name = 'e2e_saved_bundle_multi'
    const versions = { '1.0.0': {}, '1.1.0': {} }
    const madeUpAddons = [
      { name: 'e2e_server_a', title: 'E2E server A', addonType: 'server', versions },
      { name: 'e2e_server_b', title: 'E2E server B', addonType: 'server', versions },
      { name: 'e2e_pipeline', title: 'E2E pipeline', addonType: 'pipeline', versions },
    ]
    const bundle = {
      name,
      createdAt: new Date().toISOString(),
      addons: { e2e_server_a: '1.0.0', e2e_server_b: '1.0.0', e2e_pipeline: '1.0.0' } as Record<
        string,
        string | null
      >,
    }
    await page.route(
      (url) => url.pathname === '/api/addons',
      async (route) => {
        const response = await route.fetch()
        const data = await response.json()
        data.addons = [...data.addons, ...madeUpAddons]
        await route.fulfill({ response, json: data })
      },
    )
    await page.route(
      (url) => url.pathname === '/api/bundles',
      async (route) => {
        if (route.request().method() !== 'GET') return route.continue()
        const response = await route.fetch()
        const data = await response.json()
        data.bundles = [...data.bundles, bundle]
        await route.fulfill({ response, json: data })
      },
    )
    await page.route(`**/api/bundles/${name}*`, async (route) => {
      if (route.request().method() !== 'PATCH') return route.continue()
      Object.assign(bundle.addons, route.request().postDataJSON().addons)
      await route.fulfill({ status: 204 })
    })

    await page.goto(`/settings/bundles?bundle=${name}`)
    const serverA = addonRow(page, 'E2E server A')
    const serverB = addonRow(page, 'E2E server B')
    const pipeline = addonRow(page, 'E2E pipeline')
    await serverA.getByRole('gridcell', { name: 'E2E server A' }).click()
    await serverB
      .getByRole('gridcell', { name: 'E2E server B' })
      .click({ modifiers: ['ControlOrMeta'] })
    await pipeline
      .getByRole('gridcell', { name: 'E2E pipeline' })
      .click({ modifiers: ['ControlOrMeta'] })
    await expectRowSelection([serverA, serverB, pipeline])

    await serverB.getByText('1.0.0').click()
    const saved = page.waitForResponse(
      (r) => r.request().method() === 'PATCH' && r.url().includes(`/api/bundles/${name}`),
    )
    await page.locator('.options [data-value="1.1.0"]').click()
    await expect(serverA.getByText('1.1.0')).toBeVisible()
    await expect(serverB.getByText('1.1.0')).toBeVisible()
    // pipeline addons can't change on a saved bundle
    await expect(pipeline.getByText('1.0.0')).toBeVisible()

    // what the page shows after a reload is what was saved
    await saved
    await page.reload()
    await expect(serverA.getByText('1.1.0')).toBeVisible()
    await expect(serverB.getByText('1.1.0')).toBeVisible()
    await expect(pipeline.getByText('1.0.0')).toBeVisible()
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

  test('search the bundles, and hide the archived ones', async ({ page }) => {
    await withMadeUpBundles(
      page,
      { e2e_find_me: '1.0.0', e2e_other: '1.0.0', e2e_old: '1.0.0' },
      { e2e_old: { isArchived: true } },
    )
    await page.goto('/settings/bundles?bundle=e2e_other')
    const old = bundleRow(page, 'e2e_old (archived)')
    await expect(old).toBeVisible()
    await expectRowSelection([bundleRow(page, 'e2e_other')])

    const panel = page.locator('.table-list-header').filter({ hasText: 'Bundles' })
    await panel.locator('[data-pin-id="search"]').click()
    await panel.getByPlaceholder('Search').fill('find')
    await expect(bundleRow(page, 'e2e_find_me')).toBeVisible()
    await expect(bundleRow(page, 'e2e_other')).toBeHidden()
    await panel.locator('[data-pin-id="search"]').click()
    await expect(bundleRow(page, 'e2e_other')).toBeVisible()

    await panel.locator('[data-pin-id="archived"]').click()
    await expect(old).toBeHidden()
    await expect(bundleRow(page, 'e2e_other')).toBeVisible()
  })

  test('show the project bundles, and the badges of the bundles', async ({ page }) => {
    // dev bundles are listed for developers only
    await page.route(
      (url) => url.pathname === '/api/info',
      async (route) => {
        const response = await route.fetch()
        const info = await response.json()
        if (info.user) info.user.data = { ...info.user.data, isDeveloper: true }
        await route.fulfill({ response, json: info })
      },
    )
    const badges = { e2e_live: 'Production', e2e_next: 'Staging', e2e_mine: 'Dev' }
    await withMadeUpBundles(
      page,
      { e2e_live: '1.0.0', e2e_next: '1.0.0', e2e_mine: '1.0.0', e2e_of_project: '1.0.0' },
      {
        e2e_live: { isProduction: true },
        e2e_next: { isStaging: true },
        e2e_mine: { isDev: true },
        e2e_of_project: { isProject: true },
      },
    )
    await page.goto('/settings/bundles?bundle=e2e_live')
    for (const [name, badge] of Object.entries(badges)) {
      await expect(bundleRow(page, name).getByText(badge, { exact: true })).toBeVisible()
    }
    const ofProject = bundleRow(page, 'e2e_of_project')
    await expect(ofProject).toBeHidden()

    const toggle = page
      .locator('.table-list-header')
      .filter({ hasText: 'Bundles' })
      .locator('[data-pin-id="project"]')
    await toggle.click()
    await expect(ofProject.getByText('Project', { exact: true })).toBeVisible()
    await page.reload()
    await expect(ofProject).toBeVisible()

    await toggle.click()
    await expect(ofProject).toBeHidden()
    await expect(bundleRow(page, 'e2e_live')).toBeVisible()
  })

  test('two compared bundles scroll and sort together', async ({ page }) => {
    await withMadeUpBundles(page, { e2e_compare_a: '1.0.0', e2e_compare_b: '2.0.0' })
    await page.goto('/settings/bundles?bundle=e2e_compare_a')
    await expect(addonRow(page, 'E2E addon 01')).toBeVisible()
    await bundleRow(page, 'e2e_compare_b').click({ modifiers: ['ControlOrMeta'] })
    const lists = page.getByRole('grid', { name: 'Addons' })
    await expect(lists).toHaveCount(2)
    const [left, right] = [lists.nth(0), lists.nth(1)]
    const addon = (list: Locator, number: string) =>
      list.getByRole('gridcell', { name: `E2E addon ${number}`, exact: true })
    const expectInView = async (number: string, timeout?: number) => {
      await expect(addon(left, number)).toBeInViewport({ timeout })
      await expect(addon(right, number)).toBeInViewport({ timeout })
    }
    await expectInView('01')

    await left.hover()
    // an addon's panel above the lists can load after them, which pushes their end out of view
    await expect(async () => {
      await page.mouse.wheel(0, 10_000)
      await expectInView('60', 1000)
    }).toPass()
    await right.hover()
    await page.mouse.wheel(0, -10_000)
    await expectInView('01')

    const title = right.getByRole('columnheader').filter({ hasText: 'Title' })
    for (const direction of ['ascending', 'descending']) {
      await title.hover()
      await title.getByRole('button', { name: 'sort' }).click()
      await expect(title).toHaveAttribute('aria-sort', direction)
    }
    await expectInView('60')
    await expect(addon(left, '01')).not.toBeInViewport()
  })

  test('the arrow keys go on from a right-clicked addon', async ({ page }) => {
    await withMadeUpBundles(page, { e2e_saved_bundle_keys: '1.0.0' })
    await page.goto('/settings/bundles?bundle=e2e_saved_bundle_keys')
    const [first, second, fourth, fifth] = ['01', '02', '04', '05'].map((number) =>
      addonRow(page, `E2E addon ${number}`),
    )
    await first.getByRole('gridcell', { name: 'E2E addon 01' }).click()
    await expectRowSelection([first])

    await fourth.getByRole('gridcell', { name: 'E2E addon 04' }).click({ button: 'right' })
    await expect(menuItem(page, 'View in market')).toBeVisible()
    await expectRowSelection([fourth], [first])
    await page.keyboard.press('Escape')
    await page.getByRole('grid', { name: 'Addons' }).press('ArrowDown')

    await expectRowSelection([fifth], [first, second, fourth])
  })

  test('a version picked in a new bundle is set for all shift clicked addons', async ({ page }) => {
    await withMadeUpBundles(page, { e2e_saved: '1.0.0' })
    await page.goto('/settings/bundles?bundle=e2e_saved')
    await page.getByRole('button', { name: /Add bundle/ }).click()
    await expect(page.getByLabel('Bundle name')).toBeVisible()
    const [first, second, third, fourth] = ['01', '02', '03', '04'].map((number) =>
      addonRow(page, `E2E addon ${number}`),
    )
    // a new bundle starts with the latest versions
    for (const addon of [first, second, third, fourth]) {
      await expect(addon.locator('.dropdown')).toContainText('2.0.0')
    }

    await first.getByRole('gridcell', { name: 'E2E addon 01' }).click()
    await third.getByRole('gridcell', { name: 'E2E addon 03' }).click({ modifiers: ['Shift'] })
    await expectRowSelection([first, second, third], [fourth])
    await second.locator('.dropdown').click()
    await page.locator('.options [data-value="1.0.0"]').click()

    for (const addon of [first, second, third]) {
      await expect(addon.locator('.dropdown')).toContainText('1.0.0')
    }
    await expect(fourth.locator('.dropdown')).toContainText('2.0.0')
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
    await expect(bundleRow(page, name)).toBeVisible()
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

  /** A server addon of the bundle with another version the server accepts, or skips the test */
  const findServerAddonChange = async (
    api: AyonApi,
    bundle: Bundle,
  ): Promise<{ addon: Addon; version: string }> => {
    for (const addon of await listAddons(api)) {
      const current = bundle.addons[addon.name]
      if (addon.addonType !== 'server' || !current) continue
      for (const version of Object.keys(addon.versions)) {
        if (version === current) continue
        const addons = { ...bundle.addons, [addon.name]: version }
        if (await api.isBundleValid({ addons, installerVersion: bundle.installerVersion })) {
          return { addon, version }
        }
      }
    }
    test.skip(true, 'needs a server addon with a second version in the production bundle')
    throw new Error('skipped')
  }

  test('save a duplicated bundle with another addon version, then archive it', async ({
    page,
    api,
  }) => {
    const { name, production } = await saveProductionCopy(api)
    const { addon, version } = await findServerAddonChange(api, production)
    const copy = `${name}-01`
    created.push(copy)

    await page.goto('/settings/bundles')
    await bundleRow(page, name).click({ button: 'right' })
    await menuItem(page, 'Duplicate and edit').click()
    await expect(page.getByLabel('Bundle name')).toHaveValue(copy)
    await addonRow(page, addon.title).locator('.dropdown').click()
    await page.locator('.options li').getByText(version, { exact: true }).click()
    await page.getByRole('button', { name: /Create new bundle/ }).click()

    await expect(toast(page, 'Bundle created')).toBeVisible()
    await expectRowSelection([bundleRow(page, copy)], [bundleRow(page, name)])
    const saved = await api.getBundle(copy)
    expect(saved?.addons).toEqual({ ...production.addons, [addon.name]: version })
    expect(saved?.installerVersion).toBe(production.installerVersion)
    // the source is not changed
    expect((await api.getBundle(name))?.addons).toEqual(production.addons)

    await bundleRow(page, copy).click({ button: 'right' })
    await menuItem(page, 'Archive').click()
    await expect(toast(page, 'Bundles archived')).toBeVisible()
    await expect(bundleRow(page, `${copy} (archived)`)).toBeVisible()
    await expect.poll(async () => (await api.getBundle(copy))?.isArchived).toBe(true)
    expect((await api.getBundle(name))?.isArchived).toBeFalsy()
  })

  test('change a server addon version of a saved bundle', async ({ page, api }) => {
    const { name, production } = await saveProductionCopy(api)
    const { addon, version } = await findServerAddonChange(api, production)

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
