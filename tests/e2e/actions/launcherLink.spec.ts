import { randomBytes } from 'crypto'
import { toast } from '@ynput/ayon-e2e'
import { Page } from '@playwright/test'
import { expect, test as base } from '../fixtures'
import type { AyonApi } from '../support/api'
import { OverviewPage } from '../pages/OverviewPage'

// Launcher actions. The action list and its execution are faked for the page, with a link nothing
// handles: a test never opens a real launcher. The event a launcher takes is real.
const action = {
  identifier: 'e2e.launch',
  label: 'Launch action',
  category: 'application',
  featured: true,
  addonName: 'e2e',
  addonVersion: '1.0.0',
  variant: 'production',
  icon: { type: 'material-symbols', name: 'rocket_launch' },
}
const MESSAGE = 'has not picked up this action yet'
// the page waits 10 seconds for a reaction
const AFTER_WAIT = { timeout: 20_000 }

class Launches {
  tokens: string[] = []
  events: string[] = []
  sockets = { open: 0, closed: 0 }

  constructor(private page: Page, private api: AyonApi) {
    page.on('websocket', (socket) => {
      this.sockets.open++
      socket.on('close', () => this.sockets.closed++)
    })
  }

  async mock() {
    await this.page.route('**/api/actions/list?*', (route) =>
      route.fulfill({ json: { actions: [action] } }),
    )
    await this.page.route('**/api/actions/execute?*', async (route) => {
      const token = randomBytes(32).toString('hex')
      const { id } = await this.api.post('/api/events', {
        topic: 'action.launcher',
        hash: token,
        finished: false,
        description: 'e2e launcher action',
        summary: { addon_name: 'e2e', addon_version: '1.0.0', action_identifier: 'e2e.launch' },
        payload: { args: [], context: { projectName: 'e2e', entityType: 'project' } },
      })
      this.events.push(id)
      this.tokens.push(token)
      const uri = `ayon-test-nohandler://action?server_url=http%3A%2F%2Flocalhost&token=${token}`
      await route.fulfill({ json: { type: 'launcher', success: true, payload: { uri } } })
    })
  }

  async launch() {
    const count = this.tokens.length
    await this.page.locator(`.actions [data-tooltip="${action.label}"]`).click()
    await expect.poll(() => this.tokens.length).toBe(count + 1)
    return this.tokens[count]
  }

  /** what a launcher does first when it starts */
  take(token: string) {
    return this.api.get(`/api/actions/take/${token}`)
  }

  async cleanUp() {
    for (const id of this.events) await this.api.delete(`/api/events/${id}`)
  }
}

const test = base.extend<{ launches: Launches }>({
  launches: async ({ page, api, projectName, browserName }, use) => {
    // only headless Chromium lacks it; the way the link is opened depends on it
    if (browserName === 'chromium') await page.addInitScript(() => ((window as any).chrome ??= {}))
    const launches = new Launches(page, api)
    await launches.mock()
    await new OverviewPage(page).goto(projectName)
    await use(launches)
    await launches.cleanUp()
  },
})

// headless browsers have no other window, so the focus is simulated
const setFocused = (page: Page, focused: boolean) =>
  page.evaluate((focused) => {
    document.hasFocus = () => focused
    window.dispatchEvent(new Event(focused ? 'focus' : 'blur'))
  }, focused)

test('says when no launcher took the action, until one does, and stays on the page', async ({
  page,
  launches,
}) => {
  await page.route('**/e2e-slow', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3000))
    await route.fulfill({ body: 'done' })
  })
  const url = page.url()
  await expect.poll(() => launches.sockets.open).toBeGreaterThan(0)
  const { closed } = launches.sockets
  await page.evaluate(() => {
    const seen = ((window as any).seen = [] as string[])
    window.addEventListener('pagehide', () => seen.push('pagehide'))
    fetch('/e2e-slow').then(
      () => seen.push('request done'),
      () => seen.push('request cancelled'),
    )
  })

  await launches.launch()
  const token = await launches.launch()
  await expect(toast(page, MESSAGE)).toBeVisible(AFTER_WAIT)
  await expect(page.locator('.Toastify__toast', { hasText: MESSAGE })).toHaveCount(1)
  expect(page.url()).toBe(url)
  expect(await page.evaluate(() => (window as any).seen)).toEqual(['request done'])
  expect(launches.sockets.closed).toBe(closed)

  // it stays while the action waits, which is checked every 3 seconds
  await page.waitForTimeout(4000)
  await expect(toast(page, MESSAGE)).toBeVisible()
  await launches.take(token)
  // well before it closes by itself
  await expect(toast(page, MESSAGE)).toBeHidden({ timeout: 5000 })
})

test('says nothing when a launcher took the action in the background', async ({
  page,
  launches,
}) => {
  const token = await launches.launch()
  const check = page.waitForResponse(
    (res) => !!res.request().postData()?.includes('GetLauncherActions'),
    AFTER_WAIT,
  )
  await launches.take(token)
  await check
  await page.waitForTimeout(500)
  await expect(toast(page, MESSAGE)).toBeHidden()
})

test('says nothing while the page has no focus, and closes when it loses it later', async ({
  page,
  launches,
}) => {
  await launches.launch()
  await setFocused(page, false)
  await page.waitForTimeout(11_000)
  await expect(toast(page, MESSAGE)).toBeHidden()

  await setFocused(page, true)
  await expect(toast(page, MESSAGE)).toBeVisible(AFTER_WAIT)
  await setFocused(page, false)
  await expect(toast(page, MESSAGE)).toBeHidden({ timeout: 2000 })
})

test('the message leads to the launcher downloads', async ({ page, launches }) => {
  await launches.launch()
  await toast(page, MESSAGE).getByRole('button', { name: 'Get launcher' }).click(AFTER_WAIT)
  await expect(page).toHaveURL(/\/account\/downloads$/)
})
