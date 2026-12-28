import type { Page } from '@playwright/test'
import { expect, test } from '../fixtures'

// Bundles are studio wide, so the tests don't change them: only the page sees whether an addon is
// installed, in the bundle, or has frontend modules. No addon has to be on the server.

type AddonState = {
  /** undefined: not installed */
  installed?: string
  inBundle?: boolean
  modules?: Record<string, string[]>
}

const isPath = (path: string) => (url: URL) => url.pathname === path

const fakeAddon = async (page: Page, name: string, state: AddonState) => {
  await page.route(isPath('/api/addons'), async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    const response = await route.fetch()
    const data = await response.json()
    data.addons = data.addons.filter((addon: { name: string }) => addon.name !== name)
    if (state.installed) {
      data.addons.push({
        name,
        title: name,
        description: '',
        addonType: 'server',
        versions: { [state.installed]: {} },
        ...(state.inBundle && { productionVersion: state.installed }),
      })
    }
    await route.fulfill({ response, json: data })
  })

  await page.route(isPath('/api/frontendModules'), async (route) => {
    const response = await route.fetch()
    const data = await response.json()
    const others = data.filter((addon: { addonName: string }) => addon.addonName !== name)
    const own = state.modules
      ? [{ addonName: name, addonVersion: state.installed, modules: state.modules }]
      : []
    await route.fulfill({ response, json: [...others, ...own] })
  })
}

// the page sees the signed-in admin as a manager
const asManager = (page: Page) =>
  page.route(isPath('/api/info'), async (route) => {
    const response = await route.fetch()
    const info = await response.json()
    if (info.user) info.user.data = { ...info.user.data, isAdmin: false, isManager: true }
    await route.fulfill({ response, json: info })
  })

// the installed addon's files, with a `checkLicense` module that answers `licensed`
const fakeLicenseCheck = (page: Page, name: string, licensed: boolean) =>
  page.route(isPath(`/addons/${name}/1.0.0/frontend/modules/${name}/remoteEntry.js`), (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `export const init = () => {}
        export const get = async () => () => ({ default: ({ siteInfo }) => !!siteInfo && ${licensed} })`,
    }),
  )

const subscription = (page: Page) => page.getByText('Premium Addons')

test.describe('addon page without its addon', () => {
  test('not installed: the subscription dialog', async ({ page, projectName }) => {
    await fakeAddon(page, 'planner', {})
    await page.goto(`/projects/${projectName}/scheduler`)

    await expect(subscription(page)).toBeVisible()
    await page.getByText('Already subscribed?').getByRole('link', { name: 'Market' }).click()
    await expect(page).toHaveURL(/\/market/)
  })

  test('not installed: other users are sent to an admin', async ({ page, projectName }) => {
    await fakeAddon(page, 'planner', {})
    await asManager(page)
    await page.goto(`/projects/${projectName}/scheduler`)

    await expect(page.getByText('Ask your AYON administrator to install the addon')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Market' })).toBeHidden()
  })

  test('installed but not in the bundle: an admin can add it to a copy', async ({
    page,
    projectName,
  }) => {
    await fakeAddon(page, 'planner', { installed: '1.0.0' })
    await page.goto(`/projects/${projectName}/scheduler`)

    await expect(
      page.getByText('The planner addon is not active in the production bundle'),
    ).toBeVisible()
    await expect(page.getByText('This addon needs an AYON subscription.')).toBeVisible()
    await expect(subscription(page)).toBeHidden()

    await page.getByRole('button', { name: 'Open Bundles' }).click()
    await expect(page).toHaveURL(/\/settings\/bundles/)
    await expect(page.getByRole('row', { name: /planner/ })).toHaveClass(/p-highlight|selected/)
  })

  for (const [name, path] of [
    ['planner', 'scheduler'],
    ['review', 'reviews'],
    ['reports', 'reports'],
  ]) {
    test(`${name} installed but not in the bundle: the addon knows the license`, async ({
      page,
      projectName,
    }) => {
      await fakeAddon(page, name, { installed: '1.0.0' })
      await fakeLicenseCheck(page, name, true)
      await page.goto(`/projects/${projectName}/${path}`)

      await expect(page.getByText(`The ${name} addon is not active in the`)).toBeVisible()
      await expect(page.getByText('This addon needs an AYON subscription.')).toBeHidden()
      await expect(subscription(page)).toBeHidden()

      await fakeLicenseCheck(page, name, false)
      await page.reload()
      await expect(subscription(page)).toBeVisible()
      await expect(page.getByText('Already subscribed?')).toBeHidden()
    })
  }

  test('installed but not in the bundle: other users are sent to an admin', async ({
    page,
    projectName,
  }) => {
    await fakeAddon(page, 'planner', { installed: '1.0.0' })
    await asManager(page)
    await page.goto(`/projects/${projectName}/scheduler`)

    await expect(page.getByText('Ask your AYON administrator to add planner')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Open Bundles' })).toBeHidden()
  })

  test('failed addon list: a retry finds the addon in the bundle', async ({
    page,
    projectName,
  }) => {
    await fakeAddon(page, 'planner', { installed: '1.0.0', inBundle: true })
    let failing = true
    await page.route(isPath('/api/addons'), (route) =>
      failing ? route.fulfill({ status: 500, json: { detail: 'e2e' } }) : route.fallback(),
    )
    await page.goto(`/projects/${projectName}/scheduler`)

    await expect(page.getByText('Could not check the planner addon')).toBeVisible()
    await expect(subscription(page)).toBeHidden()

    failing = false
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByText('The planner addon did not load')).toBeVisible()
  })

  for (const [name, modules] of [
    ['without a page', { reports: ['manifest'] }],
    ['with a legacy page that fails to load', { reports: ['Reports'] }],
  ] as const) {
    test(`reports in the bundle ${name}: did not load`, async ({ page, projectName }) => {
      await fakeAddon(page, 'reports', {
        installed: '0.9.9',
        inBundle: true,
        modules: Object.fromEntries(Object.entries(modules).map(([k, v]) => [k, [...v]])),
      })
      await page.goto(`/projects/${projectName}/reports`)

      await expect(page.getByText('The reports addon did not load')).toBeVisible({
        timeout: 30_000,
      })
      await expect(subscription(page)).toBeHidden()
    })
  }
})
