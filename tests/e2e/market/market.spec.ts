import type { Page, WebSocketRoute } from '@playwright/test'
import { expect, test } from '../fixtures'

const marketAddon = (name: string, title: string, flags: string[]) => ({
  name,
  title,
  description: `${title} description`,
  orgName: 'ynput-official',
  orgTitle: 'Ynput',
  icon: null,
  tags: [],
  flags,
  latestVersion: '1.0.0',
  links: [],
  available: true,
  currentProductionVersion: null,
  currentLatestVersion: null,
  isOutdated: false,
})

const ADDONS = [
  marketAddon('e2e_studio_only', 'E2E Studio Only', ['licensed', 'studio-only']),
  marketAddon('e2e_power', 'E2E Power', ['licensed', 'power-feature']),
]

// the market comes from Ynput Cloud through the server, so the page gets fixed addons
const routeMarket = async (page: Page) => {
  await page.route('**/api/market/addons', (route) => route.fulfill({ json: { addons: ADDONS } }))
  await page.route('**/api/market/addons/*', (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop()
    const addon = ADDONS.find((a) => a.name === name)
    if (!addon) return route.fallback()
    return route.fulfill({ json: { ...addon, versions: [], warning: null } })
  })
}

test.describe('market', () => {
  test('a studio-only addon is not offered with a Pro subscription', async ({ page }) => {
    await routeMarket(page)

    await page.goto('/market?selected=e2e_studio_only')

    await expect(page.getByRole('heading', { name: 'E2E Studio Only', level: 2 })).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.getByText('Studio only', { exact: true })).toBeVisible()
    await expect(page.getByText('Pro', { exact: true })).toHaveCount(0)

    await page.getByText('E2E Power', { exact: true }).click()

    await expect(page.getByRole('heading', { name: 'E2E Power', level: 2 })).toBeVisible()
    await expect(page.getByText('Pro', { exact: true })).toBeVisible()
    await expect(page.getByText('Studio', { exact: true })).toBeVisible()
    await expect(page.getByText('Studio only', { exact: true })).toHaveCount(0)
  })

  test('open addon details reflect versions installed and removed while browsing', async ({
    page,
  }) => {
    const addon = {
      ...marketAddon('e2e_updates', 'E2E Updates', []),
      latestVersion: '2.0.0',
      currentProductionVersion: '1.0.0',
    }
    let installed = ['1.0.0']
    const marketState = () => ({
      ...addon,
      currentLatestVersion: installed[0],
      isOutdated: !installed.includes(addon.latestVersion),
    })

    await page.route('**/api/connect', (route) => route.fulfill({ json: { connected: true } }))
    await page.route('**/api/market/addons', (route) =>
      route.fulfill({ json: { addons: [marketState()] } }),
    )
    await page.route(`**/api/market/addons/${addon.name}`, (route) =>
      route.fulfill({ json: { ...marketState(), versions: [] } }),
    )
    await page.route(
      (url) => url.pathname === '/api/addons',
      async (route) => {
        const response = await route.fetch()
        const data = await response.json()
        const versions = Object.fromEntries(installed.map((version) => [version, {}]))
        await route.fulfill({ json: { addons: [...data.addons, { ...addon, versions }] } })
      },
    )
    let socket: WebSocketRoute | undefined
    await page.routeWebSocket('**/ws', (route) => {
      socket = route
    })

    await page.goto(`/market?filter=updates&selected=${addon.name}`)
    const downloaded = page.getByText('Downloaded versions', { exact: true }).locator('..')
    const update = page.getByRole('button', { name: 'Update', exact: true })
    await expect(downloaded).toContainText('1.0.0')
    await expect(page.getByRole('link', { name: /^Bundle\b/ })).toBeVisible()
    await expect(update).toBeVisible()
    await expect.poll(() => !!socket).toBe(true)

    installed = ['2.0.0', '1.0.0']
    socket?.send(JSON.stringify({ topic: 'addon.hot_load', status: 'finished' }))
    await expect(update).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Use 2.0.0' })).toBeVisible()
    await expect(downloaded).toContainText('2.0.0')

    installed = ['1.0.0']
    socket?.send(JSON.stringify({ topic: 'addon.hot_unload', status: 'finished' }))
    await expect(page.getByRole('link', { name: /^Bundle\b/ })).toBeVisible()
    await expect(downloaded).toContainText('1.0.0')
    await expect(downloaded).not.toContainText('2.0.0')
  })
})
