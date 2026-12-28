import type { Page } from '@playwright/test'
import { confirmDialog, menuItem, uniqueName } from '@ynput/ayon-e2e'
import { answerConfirm, expect, expectConfirm, FakeServer, test } from '../support/confirm'
import { graphqlOperation } from '../support/graphql'

// `server` answers the restart, so the shared server never restarts.

const RESTART = 'POST /api/system/restart'
const question = { header: 'Restart Server?', cancel: 'No', confirm: 'Yes' }

const requireRestart = (server: FakeServer, required: boolean) =>
  server.page.route('**/api/system/restartRequired', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { required, reason: required ? 'E2E addon was installed' : null } })
      : route.fallback(),
  )

const openAdminMenu = (page: Page) =>
  page.getByRole('button', { name: 'Admin', exact: true }).click()

const snooze = (page: Page) => page.evaluate(() => localStorage.getItem('restart-snooze'))

test.describe('restart server', () => {
  test.beforeEach(({ server }) => server.on('POST', '/api/system/restart'))

  test('the restart banner restarts only after a yes', async ({ page, server }) => {
    await requireRestart(server, true)
    // the page fixture snoozes the banner
    await page.addInitScript(() => localStorage.removeItem('restart-snooze'))
    await page.goto('/account')
    const banner = page.getByText('E2E addon was installed')
    const restart = page.getByRole('button', { name: 'Restart', exact: true })
    await expect(banner).toBeVisible()

    await restart.click()
    const confirm = await expectConfirm(page, question)
    // a question without a text has no empty body
    await expect(confirm.locator('.body')).toHaveCount(0)
    await answerConfirm(page, 'No')
    await expect(banner).toBeVisible()
    expect(server.changes).toEqual([])

    await restart.click()
    await answerConfirm(page, 'Yes')
    await expect.poll(() => server.changes).toEqual([RESTART])
  })

  test('the admin menu restarts only after a yes, and that ends the snooze', async ({
    page,
    server,
  }) => {
    await requireRestart(server, true)
    await page.goto('/account')
    // the page fixture snoozes the banner
    await expect(page.getByRole('button', { name: 'Admin', exact: true })).toBeVisible()
    await expect(page.getByText('E2E addon was installed')).toBeHidden()
    expect(await snooze(page)).not.toBeNull()

    await openAdminMenu(page)
    await menuItem(page, 'Restart Required').click()
    await expectConfirm(page, question)
    await answerConfirm(page, 'Escape')
    expect(await snooze(page)).not.toBeNull()
    expect(server.changes).toEqual([])

    // the menu may have closed with the question
    await expect(async () => {
      if (!(await menuItem(page, 'Restart Required').isVisible())) await openAdminMenu(page)
      await menuItem(page, 'Restart Required').click({ timeout: 1_000 })
      await expect(confirmDialog(page)).toBeVisible({ timeout: 1_000 })
    }).toPass()
    await answerConfirm(page, 'Yes')
    await expect.poll(() => server.changes).toEqual([RESTART])
    expect(await snooze(page)).toBeNull()
  })

  test('an installed release asks to restart', async ({ page, server }) => {
    const release = {
      name: '2000.01.01-1200-e2e',
      release: 'e2e',
      label: 'E2E',
      bio: '',
      icon: '',
      createdAt: '2000-01-01T12:00:00Z',
      isLatest: true,
      addons: ['e2e_addon'],
      mandatoryAddons: ['e2e_addon'],
    }
    const fake: Record<string, unknown> = {
      '/api/connect': { connected: true, instanceId: 'e2e' },
      '/api/market/releases': { releases: [release] },
      [`/api/market/releases/${release.name}`]: {
        ...release,
        addons: [{ name: 'e2e_addon', version: '1.0.0', url: 'https://example.com/e2e.zip' }],
        installers: [],
        dependencyPackages: [],
      },
    }
    await page.route(
      (url) => url.pathname in fake,
      (route) =>
        route.request().method() === 'GET'
          ? route.fulfill({ json: fake[new URL(route.request().url()).pathname] })
          : route.fallback(),
    )
    // the install runs when the page first asks, and the websocket tells when it is done
    let tellPage: (message: string) => void = () => {}
    await page.routeWebSocket(/\/ws$/, (ws) => {
      ws.connectToServer()
      tellPage = (message) => ws.send(message)
    })
    const event = {
      id: '',
      topic: 'addon.install_from_url',
      description: '',
      status: 'in_progress',
    }
    await page.route('**/graphql', async (route) => {
      if (graphqlOperation(route.request()) !== 'GetInstallEvents') return route.fallback()
      await route.fulfill({ json: { data: { events: { edges: [{ node: event }] } } } })
    })
    server.on('POST', '/api/bundles')
    await requireRestart(server, false)

    // the page picks up an install that was running when it loads
    await page.addInitScript(() => sessionStorage.removeItem('install-progress-event-ids'))
    const install = async () => {
      server.changes.length = 0
      Object.assign(event, { id: uniqueName('install'), status: 'in_progress' })
      server.on('POST', '/api/addons/install', { json: { eventId: event.id } })
      await page.goto('/account')
      await openAdminMenu(page)
      await menuItem(page, 'Update Pipeline').click()
      await page.getByRole('button', { name: /Confirm$/ }).click()
      await expect(page.getByText(/^Installing/)).toBeVisible()
      event.status = 'finished'
      tellPage(JSON.stringify(event))
      await page.getByRole('button', { name: 'Restart now' }).click()
      await expect(page).toHaveURL(/\/settings\/bundles/)
      await expectConfirm(page, question)
    }
    await install()
    await answerConfirm(page, 'No')
    expect(server.changes).not.toContain(RESTART)

    await install()
    await answerConfirm(page, 'Yes')
    await expect.poll(() => server.changes).toContain(RESTART)
    expect(server.changes.filter((change) => change === RESTART)).toHaveLength(1)
  })
})
