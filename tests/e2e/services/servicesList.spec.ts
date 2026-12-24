import type { Page } from '@playwright/test'
import { confirmDialog, expectRowSelection, menuItem, toast } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'

/** The page's own list of services: starting, stopping and deleting them never reaches the server */
const mockServices = async (page: Page, names: string[]) => {
  let services = names.map((name) => ({
    name,
    hostname: 'e2e-host',
    addonName: 'e2e_services',
    addonVersion: '1.0.0',
    service: 'worker',
    shouldRun: true,
    isRunning: true,
    lastSeenDelta: 1,
    data: { image: 'e2e/worker', env: {} },
  }))
  await page.route('**/api/services', (route) => route.fulfill({ json: { services } }))
  await page.route('**/api/services/*', (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop()!
    if (route.request().method() === 'DELETE') services = services.filter((s) => s.name !== name)
    else {
      const { shouldRun } = route.request().postDataJSON()
      services = services.map((s) =>
        s.name === name ? { ...s, shouldRun, isRunning: shouldRun } : s,
      )
    }
    return route.fulfill({ status: 204 })
  })
}

test.describe('services list', () => {
  test('a click on a service shows its details, the close button hides them', async ({ page }) => {
    await mockServices(page, ['e2e-first', 'e2e-second'])
    await page.goto('/services')
    const row = (name: string) =>
      page.getByRole('grid', { name: 'Services' }).getByRole('row').filter({ hasText: name })
    const title = (name: string) => page.getByRole('heading', { name, exact: true })
    const [first, second] = ['e2e-first', 'e2e-second'].map(row)
    await expect(first).toBeVisible()
    await expect(title('Service data')).toBeHidden()

    await first.click()
    // FLAG: the panel has no role or name, so it is found by its title
    const details = page
      .locator('section')
      .filter({ has: title('e2e-first') })
      .last()
    for (const text of ['e2e-host', 'e2e_services', '1.0.0', 'worker', '"image": "e2e/worker"']) {
      await expect(details).toContainText(text)
    }

    await second.click()
    await expect(title('e2e-second')).toBeVisible()
    await expect(title('e2e-first')).toBeHidden()

    await page.getByRole('button', { name: 'close', exact: true }).click()
    await expect(title('e2e-second')).toBeHidden()
    await expect(second).toBeVisible()
  })

  test('stop, start and delete the selected services', async ({ page }) => {
    await mockServices(page, ['e2e-first', 'e2e-second', 'e2e-other'])
    await page.goto('/services')
    const row = (name: string) =>
      page.getByRole('grid', { name: 'Services' }).getByRole('row').filter({ hasText: name })
    const [first, second, other] = ['e2e-first', 'e2e-second', 'e2e-other'].map(row)

    await first.click()
    await second.click({ modifiers: ['ControlOrMeta'] })
    await expectRowSelection([first, second], [other])

    await second.click({ button: 'right' })
    await menuItem(page, 'Stop selected').click()
    await expect(toast(page, 'Services stopped')).toBeVisible()
    await expect(first).toContainText('Disabled')
    await expect(second).toContainText('Disabled')
    await expect(other).toContainText('Running')

    await first.click({ button: 'right' })
    await menuItem(page, 'Start selected').click()
    await expect(toast(page, 'Services started')).toBeVisible()
    await expect(first).toContainText('Running')
    await expect(second).toContainText('Running')

    await second.click({ button: 'right' })
    await menuItem(page, 'Delete selected').click()
    await confirmDialog(page).getByRole('button', { name: 'Delete' }).click()
    await expect(first).toBeHidden()
    await expect(second).toBeHidden()
    await expect(other).toBeVisible()
  })
})
