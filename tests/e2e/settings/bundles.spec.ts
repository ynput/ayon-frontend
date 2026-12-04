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
})
