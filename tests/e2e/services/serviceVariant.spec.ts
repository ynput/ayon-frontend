import type { Page, Request } from '@playwright/test'
import { dialog, formRow, menuItem, uniqueName } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'

// The settings variant picked in the Services dialog ends up in the service's env. ayon_api reads
// AYON_DEFAULT_SETTINGS_VARIANT, the AYON launcher starts on staging only with AYON_USE_STAGING=1.
// Hosts, the addon and the service are mocked and the spawn and patch requests never reach the
// server, so no service is started on a real host.

const HOST = 'e2e-host'
const ADDON = { name: 'e2e_services', title: 'E2E services', version: '1.0.0', service: 'worker' }

const mockHostsAndAddon = async (page: Page) => {
  await page.route('**/api/hosts', (route) =>
    route.fulfill({
      json: { hosts: [{ name: HOST, lastSeen: new Date().toISOString(), health: {} }] },
    }),
  )
  await page.route(
    (url) => url.pathname === '/api/addons' && url.searchParams.get('details') === '1',
    async (route) => {
      const response = await route.fetch()
      const json = await response.json()
      json.addons.push({
        name: ADDON.name,
        title: ADDON.title,
        versions: {
          [ADDON.version]: {
            services: {
              [ADDON.service]: { image: 'e2e/worker', environment: { LOGLEVEL: 'INFO' } },
            },
          },
        },
      })
      await route.fulfill({ response, json })
    },
  )
}

/** Answers the next request of `method` to /api/services/<name> without the server and returns it */
const captureServiceRequest = async (page: Page, name: string, method: 'PUT' | 'PATCH') => {
  let captured: Request | undefined
  await page.route(`**/api/services/${name}`, (route) => {
    if (route.request().method() !== method) return route.continue()
    captured = route.request()
    return route.fulfill({ status: 204 })
  })
  return async () => {
    await expect.poll(() => captured).toBeDefined()
    return captured!.postDataJSON()
  }
}

const pick = async (page: Page, row: string, option: string) => {
  const serviceDialog = dialog(page, /service/)
  await formRow(serviceDialog, row).locator('.dropdown').click()
  await page.locator('.options .option').filter({ hasText: option }).first().click()
  await expect(formRow(serviceDialog, row).locator('.dropdown')).toContainText(option)
}

test.describe('services: settings variant', () => {
  test('a service spawned on staging gets both staging variables', async ({ page }) => {
    const name = uniqueName('svc')
      .toLowerCase()
      .replace(/[^a-z0-9.-]/g, '-')
    await mockHostsAndAddon(page)
    const spawned = await captureServiceRequest(page, name, 'PUT')

    await page.goto('/services')
    await page.getByRole('button', { name: 'New service' }).click()
    const spawnDialog = dialog(page, 'Spawn a new service')
    await expect(spawnDialog).toBeVisible()

    await pick(page, 'Host', HOST)
    await pick(page, 'Addon name', ADDON.title)
    await pick(page, 'Addon version', `${ADDON.title} ${ADDON.version}`)
    await pick(page, 'Service', ADDON.service)
    await formRow(spawnDialog, 'Service name').locator('input').fill(name)
    await formRow(spawnDialog, 'Settings variant').getByRole('button', { name: 'Staging' }).click()
    await spawnDialog.getByRole('button', { name: 'Spawn' }).click()

    const body = await spawned()
    expect(body.config.env).toEqual({
      LOGLEVEL: 'INFO',
      AYON_DEFAULT_SETTINGS_VARIANT: 'staging',
      AYON_USE_STAGING: '1',
    })
  })

  test('switching a staging service to production removes both staging variables', async ({
    page,
  }) => {
    const name = uniqueName('svc')
      .toLowerCase()
      .replace(/[^a-z0-9.-]/g, '-')
    await mockHostsAndAddon(page)
    await page.route('**/api/services', (route) =>
      route.fulfill({
        json: {
          services: [
            {
              name,
              hostname: HOST,
              addonName: ADDON.name,
              addonVersion: ADDON.version,
              service: ADDON.service,
              shouldRun: false,
              isRunning: false,
              data: {
                image: 'e2e/worker',
                env: {
                  LOGLEVEL: 'INFO',
                  AYON_DEFAULT_SETTINGS_VARIANT: 'staging',
                  AYON_USE_STAGING: '1',
                },
              },
            },
          ],
        },
      }),
    )
    const patched = await captureServiceRequest(page, name, 'PATCH')

    await page.goto('/services')
    await page.getByRole('row').filter({ hasText: name }).click({ button: 'right' })
    await menuItem(page, 'Edit service').click()
    const editDialog = dialog(page, 'Edit service')
    await expect(editDialog).toBeVisible()

    await formRow(editDialog, 'Settings variant')
      .getByRole('button', { name: 'Production' })
      .click()
    await editDialog.getByRole('button', { name: 'Update' }).click()

    const body = await patched()
    expect(body.env).toEqual({ LOGLEVEL: 'INFO' })
  })
})
