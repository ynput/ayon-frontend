import type { Page } from '@playwright/test'
import { dialog, expectRowSelection, menuItem, toast } from '@ynput/ayon-e2e'
import { answerConfirm, expect, expectConfirm, FakeServer, test } from '../support/confirm'

// Addon versions, bundles, launchers and dependency packages belong to the whole studio. The page
// sees made up ones, and `server` answers every change: nothing is deleted, archived or uploaded.

const PRODUCTION = 'e2e-production'
const OLD = ['e2e-old-1', 'e2e-old-2', 'e2e-old-3']

const fakeStudio = async (page: Page, server: FakeServer) => {
  const bundle = (name: string, version: string, more = {}) => ({
    name,
    createdAt: '2026-01-01T00:00:00Z',
    addons: { e2e_tool: version },
    installerVersion: '1.0.0',
    ...more,
  })
  const file = (name: string, version: string) => ({
    filename: name,
    platform: 'linux',
    version,
    installerVersion: version,
    size: 1000,
    sources: [],
  })
  const studio = {
    versions: ['1.0.0', '1.1.0', '1.2.0', '1.3.0'],
    bundles: [
      bundle(PRODUCTION, '1.0.0', { isProduction: true }),
      ...OLD.map((name) => bundle(name, '1.1.0')),
    ],
    installers: ['launcher-1', 'launcher-2', 'launcher-3'],
    packages: ['package-1', 'package-2', 'package-3'],
  }
  const answers: Record<string, () => unknown> = {
    '/api/addons': () => ({
      addons: [
        {
          name: 'e2e_tool',
          title: 'E2E tool',
          addonType: 'server',
          versions: Object.fromEntries(studio.versions.map((version) => [version, {}])),
        },
      ],
    }),
    '/api/desktop/installers': () => ({
      installers: studio.installers.map((name) => file(name, '1.0.0')),
    }),
    '/api/desktop/dependencyPackages': () => ({
      packages: studio.packages.map((name) => file(name, '1.0.0')),
    }),
  }
  await page.route(
    (url) => url.pathname in answers || url.pathname === '/api/bundles',
    (route) => {
      if (route.request().method() !== 'GET') return route.fallback()
      const url = new URL(route.request().url())
      if (url.pathname in answers) return route.fulfill({ json: answers[url.pathname]() })
      const archived = url.searchParams.get('archived') === 'true'
      const bundles = studio.bundles.filter((b: any) => archived || !b.isArchived)
      return route.fulfill({ json: { bundles, productionBundle: PRODUCTION, devBundles: [] } })
    },
  )
  const remove =
    (list: 'versions' | 'installers' | 'packages') => (_body: unknown, name: string) => {
      studio[list] = studio[list].filter((item) => item !== name)
    }
  server.on('DELETE', '/api/addons/*/*', { apply: remove('versions') })
  server.on('DELETE', '/api/desktop/installers/*', { apply: remove('installers') })
  server.on('DELETE', '/api/desktop/dependencyPackages/*', { apply: remove('packages') })
  server.on('PATCH', '/api/bundles/*', {
    apply: (body, name) => {
      studio.bundles = studio.bundles.map((b) => (b.name === name ? { ...b, ...body } : b))
    },
  })
  server.on('DELETE', '/api/bundles/*', {
    apply: (_body, name) => (studio.bundles = studio.bundles.filter((b) => b.name !== name)),
  })
}

const row = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name })

/** Clicks the first one, then adds the others to the selection */
const selectRows = async (page: Page, names: string[]) => {
  for (const [i, name] of names.entries()) {
    await row(page, name).click({ modifiers: i ? ['ControlOrMeta'] : [] })
  }
}

const rowMenu = async (page: Page, name: string, item: string) => {
  await row(page, name).click({ button: 'right' })
  await menuItem(page, item).click()
}

/** The server refuses these requests, until the returned function is called */
const refuse = (server: FakeServer, method: string, path: string) => {
  const allow = server.on(method, path, { status: 409, json: { detail: 'Still in use' } })
  return () => {
    allow()
    server.changes.length = 0
  }
}

/** A refused action says why, and nothing says it worked */
const expectRefused = async (page: Page, error: string, success: string) => {
  await expect(toast(page, error)).toBeVisible()
  await expect(toast(page, success)).toHaveCount(0)
}

test.describe('studio files: confirm dialogs', () => {
  test.beforeEach(({ page, server }) => fakeStudio(page, server))

  test('uninstalling addon versions names them first', async ({ page, server }) => {
    await page.goto('/settings/addons')
    await row(page, 'e2e_tool').first().click()
    const selected = ['e2e_tool 1.2.0', 'e2e_tool 1.3.0']
    await selectRows(page, selected)
    await expectRowSelection(
      selected.map((name) => row(page, name)),
      [row(page, 'e2e_tool 1.1.0')],
    )

    await page.getByRole('button', { name: /Uninstall versions$/ }).click()
    const confirm = await expectConfirm(page, {
      header: 'Delete Versions',
      cancel: 'Cancel',
      confirm: 'Delete',
    })
    await expect(confirm.getByRole('listitem')).toHaveText(selected)
    await answerConfirm(page, 'Cancel')
    await expectRowSelection(selected.map((name) => row(page, name)))
    expect(server.changes).toEqual([])

    const succeed = refuse(server, 'DELETE', '/api/addons/*/*')
    await rowMenu(page, selected[0], 'Uninstall')
    await answerConfirm(page, 'Delete')
    await expectRefused(page, 'Error deleting Versions: Still in use', 'Versions deleted')
    await expectRowSelection(selected.map((name) => row(page, name)))
    await expect(row(page, selected[0])).not.toContainText('(deleted)')
    succeed()

    await rowMenu(page, selected[0], 'Uninstall')
    await answerConfirm(page, 'Delete')
    await expect(toast(page, 'Versions deleted')).toBeVisible()
    await expect(row(page, 'e2e_tool 1.1.0')).toBeVisible()
    for (const name of selected) await expect(row(page, name)).toHaveCount(0)
    expect([...server.changes].sort()).toEqual([
      'DELETE /api/addons/e2e_tool/1.2.0',
      'DELETE /api/addons/e2e_tool/1.3.0',
    ])
  })

  test('archiving bundles names them first', async ({ page, server }) => {
    await page.goto('/settings/addons')
    await row(page, 'e2e_tool').first().click()
    await row(page, 'e2e_tool 1.1.0').click()

    await rowMenu(page, OLD[0], 'Archive')
    const confirm = await expectConfirm(page, {
      header: 'Archive Bundles',
      cancel: 'Cancel',
      confirm: 'Archive',
    })
    await expect(confirm.getByRole('listitem')).toHaveText([OLD[0]])
    await answerConfirm(page, 'close')
    await expect(row(page, OLD[0])).toBeVisible()
    expect(server.changes).toEqual([])

    const succeed = refuse(server, 'PATCH', '/api/bundles/*')
    await rowMenu(page, OLD[0], 'Archive')
    await answerConfirm(page, 'Archive')
    await expectRefused(page, 'Error archiving Bundles: Still in use', 'Bundles archived')
    await expect(row(page, OLD[0])).toBeVisible()
    succeed()

    await rowMenu(page, OLD[0], 'Archive')
    await answerConfirm(page, 'Archive')
    await expect(toast(page, 'Bundles archived')).toBeVisible()
    await expect(row(page, OLD[0])).toBeHidden()
    await expect(row(page, OLD[1])).toBeVisible()
    expect(server.changes).toEqual([`PATCH /api/bundles/${OLD[0]}`])
  })

  test('deleting bundles asks once and deletes only the selected ones', async ({
    page,
    server,
  }) => {
    await page.goto('/settings/bundles')
    await selectRows(page, OLD.slice(0, 2))
    const askDelete = async () => {
      // Delete is only in the menu with Ctrl, or for archived bundles
      await row(page, OLD[1]).click({ button: 'right', modifiers: ['ControlOrMeta'] })
      await menuItem(page, 'Delete').click()
    }

    await askDelete()
    await expectConfirm(page, {
      header: 'Delete 2 bundles',
      message: 'Are you sure? This cannot be undone',
      cancel: 'Cancel',
      confirm: 'Delete',
    })
    await answerConfirm(page, 'Cancel')
    await expectRowSelection([row(page, OLD[0]), row(page, OLD[1])], [row(page, OLD[2])])
    expect(server.changes).toEqual([])

    const succeed = refuse(server, 'DELETE', '/api/bundles/*')
    await askDelete()
    await answerConfirm(page, 'Delete')
    await expectRefused(page, 'Error deleting 2 bundles: Still in use', '2 bundles deleted')
    await expectRowSelection([row(page, OLD[0]), row(page, OLD[1])], [row(page, OLD[2])])
    succeed()

    await askDelete()
    await answerConfirm(page, 'Delete')
    await expect(toast(page, '2 bundles deleted')).toBeVisible()
    await expect(row(page, OLD[0])).toBeHidden()
    await expect(row(page, OLD[1])).toBeHidden()
    await expect(row(page, OLD[2])).toBeVisible()
    await expect(row(page, PRODUCTION)).toBeVisible()
    expect([...server.changes].sort()).toEqual(
      OLD.slice(0, 2).map((name) => `DELETE /api/bundles/${name}`),
    )
  })

  for (const { button, prefix, path } of [
    { button: 'Upload launcher', prefix: 'launcher', path: 'installers' },
    { button: 'Upload dependency package', prefix: 'package', path: 'dependencyPackages' },
  ]) {
    test(`deleting uploads names the files first: ${path}`, async ({ page, server }) => {
      await page.goto('/settings/bundles')
      // FLAG: narrow toolbars show a short label, the full one is hidden with CSS
      await page.getByRole('button').filter({ hasText: button }).click()
      const uploads = page.getByRole('dialog').or(page.locator('.dialog')).first()
      await uploads.getByRole('button', { name: 'Manage uploads' }).click()
      const [first, second, third] = [1, 2, 3].map((i) => `${prefix}-${i}`)
      await selectRows(page, [first, second])
      const askDelete = () => uploads.getByRole('button', { name: 'Delete selected' }).click()

      await askDelete()
      const confirm = await expectConfirm(page, {
        header: 'Delete selected files',
        message: 'Are you sure you want to delete the following files?',
        cancel: 'No',
        confirm: 'Yes',
      })
      await expect(confirm.getByRole('listitem')).toHaveText([first, second])
      await answerConfirm(page, 'No')
      await expect(row(page, first)).toBeVisible()
      expect(server.changes).toEqual([])

      const succeed = refuse(server, 'DELETE', `/api/desktop/${path}/*`)
      await askDelete()
      await answerConfirm(page, 'Yes')
      await expectRefused(page, 'Error deleting files: Still in use', 'Files deleted')
      await expect(row(page, first)).toBeVisible()
      await expect(row(page, second)).toBeVisible()
      succeed()

      await askDelete()
      await answerConfirm(page, 'Yes')
      await expect(toast(page, 'Files deleted')).toBeVisible()
      await expect(row(page, first)).toBeHidden()
      await expect(row(page, second)).toBeHidden()
      await expect(row(page, third)).toBeVisible()
      expect([...server.changes].sort()).toEqual(
        [first, second].map((name) => `DELETE /api/desktop/${path}/${name}`),
      )
    })
  }

  test('closing the upload dialog during an upload asks before it stops the upload', async ({
    page,
    server,
  }) => {
    // the upload hangs, so the dialog can be closed while it runs
    const uploads: string[] = []
    await page.route('**/api/addons/install', (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      uploads.push(route.request().url())
    })
    const aborted = page.waitForEvent('requestfailed', (r) => r.url().endsWith('/addons/install'))
    await page.goto('/settings/addons')
    await page.getByRole('button', { name: /Upload addons$/ }).click()
    const upload = dialog(page, 'Upload addon')
    await upload.locator('input[type="file"]').setInputFiles({
      name: 'e2e_tool-1.4.0.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from('not a real addon'),
    })
    await upload.getByRole('button', { name: /Upload$/ }).click()
    await expect.poll(() => uploads.length).toBe(1)

    await upload.locator('.header').getByRole('button', { name: 'close', exact: true }).click()
    await expectConfirm(page, {
      header: 'Cancel upload operation',
      message: 'This action will stop the files upload from completing.',
      cancel: 'No',
      confirm: 'Yes',
    })
    await answerConfirm(page, 'No')
    await expect(upload).toBeVisible()
    await expect(toast(page, 'Upload was cancelled')).toBeHidden()

    await upload.getByRole('button', { name: 'Cancel' }).click()
    await answerConfirm(page, 'Yes')
    await expect(toast(page, 'Upload was cancelled')).toBeVisible()
    await expect(upload).toBeHidden()
    await aborted
    expect(uploads).toHaveLength(1)
    expect(server.changes).toEqual([])
  })
})
