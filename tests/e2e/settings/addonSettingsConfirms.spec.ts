import type { Page } from '@playwright/test'
import { menuItem, toast } from '@ynput/ayon-e2e'
import { answerConfirm, expect, expectConfirm, FakeServer, test } from '../support/confirm'
import { fakeRemote } from '../support/fakeRemote'
import { SettingsEditor } from '../pages/SettingsEditor'

// Studio settings are everyone's: the page sees one made up addon, whose overrides live here.

const ADDON = '/api/addons/e2e_tool/1.0.0'
const DEFAULTS: Record<string, number> = { interval: 15, retries: 3, workers: 1 }

const fakeSettings = async (page: Page, server: FakeServer) => {
  let overrides: Record<string, number> = { interval: 20, retries: 5 }
  const settings = () => ({ ...DEFAULTS, ...overrides })
  const answers: Record<string, () => unknown> = {
    '/api/settings': () => ({
      bundleName: 'e2e',
      inheritedAddons: [],
      addons: [
        {
          name: 'e2e_tool',
          version: '1.0.0',
          title: 'E2E tool',
          hasSettings: true,
          hasProjectSettings: false,
          hasProjectSiteSettings: false,
          hasSiteSettings: false,
          hasStudioOverrides: true,
          settings: settings(),
          siteSettings: {},
          isBroken: false,
          isProjectBundle: false,
        },
      ],
    }),
    [`${ADDON}/settings`]: settings,
    [`${ADDON}/overrides`]: () =>
      Object.fromEntries(
        Object.entries(overrides).map(([name, value]) => [
          `root_${name}`,
          { path: [name], value, level: 'studio', inGroup: null, scope: ['studio'] },
        ]),
      ),
    [`${ADDON}/schema`]: () => ({
      title: 'E2E tool',
      type: 'object',
      properties: Object.fromEntries(
        Object.entries(DEFAULTS).map(([name, value]) => [
          name,
          { type: 'integer', title: name, default: value, scope: ['studio'], disabled: false },
        ]),
      ),
    }),
  }
  await page.route(
    (url) => url.pathname in answers,
    (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: answers[new URL(route.request().url()).pathname]() })
        : route.fallback(),
  )
  server.on('POST', `${ADDON}/overrides`, {
    apply: ({ action, path: [name] }) => {
      if (action === 'pin') overrides[name] = settings()[name]
      else delete overrides[name]
    },
  })
  server.on('DELETE', `${ADDON}/overrides`, { apply: () => (overrides = {}) })
  return () => overrides
}

test.describe('addon settings: confirm dialogs', () => {
  let editor: SettingsEditor
  let overrides: () => Record<string, number>
  const input = (name: string) => editor.field(`root_${name}`).getByRole('spinbutton')
  const change = async (name: string, value: number) => {
    await input(name).fill(`${value}`)
    await input(name).blur()
  }

  test.beforeEach(async ({ page, server }) => {
    overrides = await fakeSettings(page, server)
    editor = new SettingsEditor(page)
    // the side panel only has tabs when an addon adds one
    await fakeRemote(
      page,
      'e2e_history',
      `[{
        slot: 'addonSettings.tab',
        id: 'history',
        label: 'E2E history',
        icon: 'history',
        component: async () => ({ default: () => 'Nothing yet' }),
      }]`,
    )
    await page.goto('/settings/studio')
    await page.locator('.addon-list-table').getByRole('row').filter({ hasText: 'E2E tool' }).click()
    await editor.expandSection(editor.section('root'))
    await expect(input('interval')).toHaveValue('20')
  })

  test('"Clear all" drops the unsaved changes only after a yes', async ({ page, server }) => {
    await change('interval', 42)
    await change('workers', 8)
    const clearAll = page.getByRole('button', { name: /Clear all$/ })

    await clearAll.click()
    await expectConfirm(page, {
      header: 'Clear all changes',
      message: 'All unsaved changes will be lost. Are you sure you want to proceed?',
      cancel: 'No',
      confirm: 'Yes',
    })
    await answerConfirm(page, 'No')
    await expect(input('interval')).toHaveValue('42')
    await expect(input('workers')).toHaveValue('8')

    await clearAll.click()
    await answerConfirm(page, 'Yes')
    await expect(input('interval')).toHaveValue('20')
    await expect(input('workers')).toHaveValue('1')
    await expect(clearAll).toHaveCount(0)
    // nothing was ever sent
    expect(server.changes).toEqual([])
  })

  test('removing and pinning an override asks first', async ({ page, server }) => {
    const fieldMenu = async (name: string, item: string) => {
      await editor.field(`root_${name}`).getByText(name, { exact: true }).click({ button: 'right' })
      await menuItem(page, item).click()
    }

    await fieldMenu('interval', 'Remove studio override from interval')
    await expectConfirm(page, {
      header: 'Remove selected override',
      message: 'This action will instantly remove the selected override.',
      cancel: 'No',
      confirm: 'Yes',
    })
    await answerConfirm(page, 'close')
    await expect(input('interval')).toHaveValue('20')
    expect(server.changes).toEqual([])

    await fieldMenu('interval', 'Remove studio override from interval')
    await answerConfirm(page, 'Yes')
    await expect(toast(page, 'Override removed')).toBeVisible()
    await expect(input('interval')).toHaveValue('15')
    await expect(input('retries')).toHaveValue('5')
    expect(overrides()).toEqual({ retries: 5 })

    server.changes.length = 0
    await fieldMenu('workers', 'Add current workers value as studio override')
    await expectConfirm(page, {
      header: 'Pin override',
      message: 'This action will instantly pin the current value as an override.',
      cancel: 'No',
      confirm: 'Yes',
    })
    await answerConfirm(page, 'No')
    expect(server.changes).toEqual([])

    await fieldMenu('workers', 'Add current workers value as studio override')
    await answerConfirm(page, 'Yes')
    await expect(toast(page, 'Override pinned')).toBeVisible()
    expect(overrides()).toEqual({ retries: 5, workers: 1 })
    expect(server.changes).toEqual([`POST ${ADDON}/overrides`])

    // the server refuses: the user reads it and the override stays
    server.on('POST', `${ADDON}/overrides`, { status: 403, json: { detail: 'Not allowed' } })
    await fieldMenu('retries', 'Remove studio override from retries')
    await answerConfirm(page, 'Yes')
    await expect(toast(page, 'Unable to remove production override of e2e_tool')).toBeVisible()
    await expect(input('retries')).toHaveValue('5')
  })

  test('removing all overrides of an addon asks first', async ({ page, server }) => {
    const askRemoveAll = async () => {
      await editor.section('root').locator(':scope > .panel-header').click({ button: 'right' })
      await menuItem(page, 'Remove all studio overrides').click()
    }

    await askRemoveAll()
    await expectConfirm(page, {
      header: 'Remove all overrides',
      message: 'This action will instantly remove all overrides for this addon.',
      cancel: 'No',
      confirm: 'Yes',
    })
    await answerConfirm(page, 'Escape')
    await expect(input('interval')).toHaveValue('20')
    expect(server.changes).toEqual([])

    await askRemoveAll()
    await answerConfirm(page, 'Yes')
    await expect(toast(page, 'Overrides removed')).toBeVisible()
    await expect(input('interval')).toHaveValue('15')
    await expect(input('retries')).toHaveValue('3')
    expect(server.changes).toEqual([`DELETE ${ADDON}/overrides`])
  })

  test('leaving the page with unsaved changes asks first', async ({ page, server }) => {
    const home = page.getByRole('link', { name: /Home$/ })
    const question = {
      header: 'Unsaved changes',
      message: 'The settings have unsaved changes. Leave the page and lose them?',
      cancel: 'Stay',
      confirm: 'Leave',
    }
    const clearAll = page.getByRole('button', { name: /Clear all$/ })
    await change('interval', 42)
    await expect(clearAll).toBeEnabled()
    await page.getByRole('button', { name: /E2E history$/ }).click()
    await expect(clearAll).toBeHidden()

    await home.click()
    await expectConfirm(page, question)
    await answerConfirm(page, 'Stay')
    await expect(page).toHaveURL(/\/settings\/studio/)
    await expect(input('interval')).toHaveValue('42')
    // staying shows what is unsaved
    await expect(clearAll).toBeEnabled()

    // closing the question stays too
    await home.click()
    await answerConfirm(page, 'Escape')
    await expect(page).toHaveURL(/\/settings\/studio/)
    await expect(input('interval')).toHaveValue('42')

    await home.click()
    await answerConfirm(page, 'Leave')
    await expect(page).toHaveURL(/\/dashboard/)
    expect(server.changes).toEqual([])
  })
})
