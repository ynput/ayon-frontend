import type { Page } from '@playwright/test'
import { dialog, expectRowSelection, menuItem, toast } from '@ynput/ayon-e2e'
import { answerConfirm, expect, expectConfirm, FakeServer, test } from '../support/confirm'

// The services are made up and `server` answers every change, so no real service is touched.

const HOST = 'e2e-host'
const [RENDER, SYNC, MAIL] = ['e2e-render', 'e2e-sync', 'e2e-mail']

/** Shows three services on the page: two run, `e2e-mail` is stopped */
const fakeServices = async (page: Page, server: FakeServer) => {
  let services = [RENDER, SYNC, MAIL].map((name) => ({
    name,
    hostname: HOST,
    addonName: 'e2e_services',
    addonVersion: '1.0.0',
    service: 'worker',
    shouldRun: name !== MAIL,
    isRunning: name !== MAIL,
    lastSeenDelta: 1,
    data: { image: 'e2e/worker', env: { LOGLEVEL: 'INFO' } },
  }))
  await page.route('**/api/services', (route) => route.fulfill({ json: { services } }))
  await page.route('**/api/hosts', (route) =>
    route.fulfill({
      json: { hosts: [{ name: HOST, lastSeen: new Date().toISOString(), health: {} }] },
    }),
  )
  server.on('DELETE', '/api/services/*', {
    apply: (_body, name) => (services = services.filter((s) => s.name !== name)),
  })
  server.on('PATCH', '/api/services/*', {
    apply: ({ shouldRun }, name) => {
      if (shouldRun === undefined) return
      services = services.map((s) =>
        s.name === name ? { ...s, shouldRun, isRunning: shouldRun } : s,
      )
    },
  })
}

const row = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name })

const serviceMenu = async (page: Page, name: string, item: string) => {
  await row(page, name).click({ button: 'right' })
  await menuItem(page, item).click()
}

test.describe('services: confirm dialogs', () => {
  test.beforeEach(async ({ page, server }) => {
    await fakeServices(page, server)
    await page.goto('/services')
    await expect(row(page, RENDER)).toBeVisible()
  })

  test('deleting services asks once and deletes only the selected ones', async ({
    page,
    server,
  }) => {
    await row(page, RENDER).click()
    await row(page, SYNC).click({ modifiers: ['ControlOrMeta'] })
    const selected = [row(page, RENDER), row(page, SYNC)]
    await expectRowSelection(selected, [row(page, MAIL)])
    const question = {
      header: 'Delete Services',
      message: 'Are you sure? This cannot be undone',
      cancel: 'Cancel',
      confirm: 'Delete',
    }

    await serviceMenu(page, SYNC, 'Delete selected')
    await expectConfirm(page, question)
    await answerConfirm(page, 'Cancel')
    await expectRowSelection(selected, [row(page, MAIL)])
    expect(server.changes).toEqual([])

    // the server refuses: the services stay and the user reads why
    server.on('DELETE', '/api/services/*', { status: 409, json: { detail: 'Worker is busy' } })
    await serviceMenu(page, SYNC, 'Delete selected')
    await answerConfirm(page, 'Delete')
    await expect(toast(page, 'Worker is busy')).toBeVisible()
    await expect(row(page, SYNC)).toBeVisible()
    server.changes.length = 0

    await fakeServices(page, server)
    await serviceMenu(page, SYNC, 'Delete selected')
    await answerConfirm(page, 'Delete')

    await expect(toast(page, 'Services deleted')).toBeVisible()
    await expect(row(page, RENDER)).toBeHidden()
    await expect(row(page, SYNC)).toBeHidden()
    await expect(row(page, MAIL)).toBeVisible()
    expect([...server.changes].sort()).toEqual([
      `DELETE /api/services/${RENDER}`,
      `DELETE /api/services/${SYNC}`,
    ])
  })

  test('editing a running service stops it only after a yes, and starts it again on request', async ({
    page,
    server,
  }) => {
    const editDialog = dialog(page, 'Edit service')
    const stop = {
      header: 'Stop service',
      message: 'The service must be stopped before editing. Do you want to stop it now?',
      cancel: 'No, cancel',
      confirm: 'Yes, stop service',
    }

    await serviceMenu(page, RENDER, 'Edit service')
    await expectConfirm(page, stop)
    await answerConfirm(page, 'No, cancel')
    await expect(editDialog).toBeHidden()
    await expect(row(page, RENDER)).toContainText('Running')
    expect(server.changes).toEqual([])

    // the button in the details panel asks the same
    await row(page, RENDER).click()
    await page.getByRole('button', { name: /edit/i }).click()
    await expectConfirm(page, stop)
    await answerConfirm(page, 'Yes, stop service')
    await expect(toast(page, 'Service stopped')).toBeVisible()
    await expect(editDialog).toBeVisible()
    await expect(row(page, RENDER)).toContainText('Disabled')
    await expect(row(page, SYNC)).toContainText('Running')
    expect(server.changes).toEqual([`PATCH /api/services/${RENDER}`])

    const start = {
      header: 'Start service',
      message: 'Do you want to start the service now?',
      cancel: 'No, keep stopped',
      confirm: 'Yes, start service',
    }
    await editDialog.getByRole('button', { name: 'Update' }).click()
    await expectConfirm(page, start)
    await expect(editDialog).toBeHidden()
    await answerConfirm(page, 'No, keep stopped')
    await expect(row(page, RENDER)).toContainText('Disabled')
    // stopped and updated, not started
    expect(server.changes).toHaveLength(2)

    // stopped now, so editing it again asks nothing first
    await serviceMenu(page, RENDER, 'Edit service')
    await expect(editDialog).toBeVisible()
    await editDialog.getByRole('button', { name: 'Update' }).click()
    await expectConfirm(page, start)
    await answerConfirm(page, 'Yes, start service')
    await expect(toast(page, 'Service started')).toBeVisible()
    await expect(row(page, RENDER)).toContainText('Running')
    await expect(row(page, MAIL)).toContainText('Disabled')
    expect(server.changes).toEqual(Array(4).fill(`PATCH /api/services/${RENDER}`))
  })
})
