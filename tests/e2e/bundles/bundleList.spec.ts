import { expect, test } from '../fixtures'

// Bundles are studio wide, so the test doesn't change them: the page alone sees one more bundle
// with a very long name that is the production and staging bundle.

const LONG_NAME = `e2e-production-bundle-${'with-a-very-long-descriptive-name-'.repeat(4)}v001`

test('a long bundle name leaves its status badges in view', async ({ page }) => {
  await page.route(
    (url) => url.pathname === '/api/bundles',
    async (route) => {
      if (route.request().method() !== 'GET') return route.fallback()
      const response = await route.fetch()
      const data = await response.json()
      const source = data.bundles.find((b: any) => b.isProduction) ?? { addons: {} }
      for (const bundle of data.bundles) {
        bundle.isProduction = false
        bundle.isStaging = false
      }
      data.bundles.unshift({
        ...source,
        name: LONG_NAME,
        isProduction: true,
        isStaging: true,
        isDev: false,
        isArchived: false,
      })
      data.productionBundle = LONG_NAME
      data.stagingBundle = LONG_NAME
      await route.fulfill({ response, json: data })
    },
  )

  await page.goto('/settings/bundles')

  const list = page.locator('.bundles-table .p-datatable-wrapper')
  const row = page
    .locator('.bundles-table')
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: LONG_NAME, exact: true }) })
  const production = row.getByTestId(`${LONG_NAME}-production`)
  const staging = row.getByTestId(`${LONG_NAME}-staging`)
  await expect(production).toBeVisible()

  // the badges end inside the list, not in its horizontally scrolled-out part
  const listBox = (await list.boundingBox())!
  for (const badge of [production, staging]) {
    const box = (await badge.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(listBox.x + listBox.width)
  }
  // the cut name is shown in full on hover
  await expect(row.getByTitle(LONG_NAME, { exact: true })).toBeVisible()
})
