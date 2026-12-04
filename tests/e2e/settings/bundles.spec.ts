import { expect, test } from '../fixtures'
import { expectRowSelection, menuItem } from '@ynput/ayon-e2e'

test.describe('bundles', () => {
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
    const addonRow = (title: string) =>
      page
        .locator('.addons-table')
        .getByRole('row')
        .filter({ has: page.getByRole('cell', { name: title, exact: true }) })
    const serverA = addonRow('E2E server A')
    const serverB = addonRow('E2E server B')
    const pipeline = addonRow('E2E pipeline')
    await serverA.getByRole('cell', { name: 'E2E server A' }).click()
    await serverB
      .getByRole('cell', { name: 'E2E server B' })
      .click({ modifiers: ['ControlOrMeta'] })
    await pipeline
      .getByRole('cell', { name: 'E2E pipeline' })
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
})
