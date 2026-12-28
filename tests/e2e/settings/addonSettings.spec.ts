import type { Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { dialog, expectRowSelection, menuItem, toast } from '@ynput/ayon-e2e'
import { requireAddon } from '../support/addons'

function projectCopyDialog(page: Page, projectName: string) {
  const copySettings = dialog(page, `Copy ${projectName} production settings from...`)
  const options = page.locator('.options')
  const openDialog = async () => {
    await page.goto(`/manageProjects/projectSettings?project=${projectName}`)
    const list = page.locator('.addon-list-table')
    await expect(list).not.toHaveClass(/\bloading\b/)
    await list
      .getByRole('row')
      .filter({ has: page.getByRole('cell', { name: 'Core', exact: true }) })
      .click({ button: 'right' })
    await menuItem(page, 'Copy settings from...').click()
  }
  const openVersions = () =>
    copySettings
      .getByRole('button')
      .filter({ hasText: /^Core \d/ })
      .first()
      .click()
  return { copySettings, options, openDialog, openVersions }
}

test.describe('addon settings', () => {
  test('the addon list menu opens its dialogs for the right-clicked addon', async ({
    page,
    api,
  }) => {
    await page.goto('/settings/studio')
    const list = page.locator('.addon-list-table')
    await expect(list).not.toHaveClass(/\bloading\b/)
    const rows = await list
      .locator('tbody tr')
      .evaluateAll((trs) =>
        trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent!.trim())),
      )
    test.skip(rows.length < 2, 'the production bundle needs two addons with settings')
    const [[selectedTitle], [otherTitle, otherVersion]] = rows
    const { addons } = await api.get('/api/addons')
    const otherName = addons.find((a: any) => a.title === otherTitle).name
    const addonRow = (title: string) =>
      list.getByRole('row').filter({ has: page.getByRole('cell', { name: title, exact: true }) })
    const selected = addonRow(selectedTitle)
    const other = addonRow(otherTitle)

    // the dialogs read the selection, so opening one selects the right-clicked addon
    await selected.click()
    await other.click({ button: 'right' })
    await expect(menuItem(page, 'Low-level editor')).toBeVisible()
    await expectRowSelection([selected], [other])
    await menuItem(page, 'Low-level editor').click()

    const rawEditor = dialog(page, `${otherName} ${otherVersion} production raw settings`)
    await expect(rawEditor).toBeVisible()
    await rawEditor.getByRole('button', { name: 'close', exact: true }).click()
    await expect(rawEditor).toBeHidden()
    await expectRowSelection([other], [selected])

    await selected.click()
    await expectRowSelection([selected], [other])
    await other.click({ button: 'right' })
    await expect(menuItem(page, 'Copy settings from...')).toBeVisible()
    await expectRowSelection([selected], [other])
    await menuItem(page, 'Copy settings from...').click()

    const copySettings = dialog(page, 'Copy production settings from...')
    await expect(copySettings).toContainText(`${otherTitle} ${otherVersion}`)
    await expect(copySettings).not.toContainText(selectedTitle)
    await copySettings.getByRole('button', { name: 'close', exact: true }).click()
    await expect(copySettings).toBeHidden()
    await expectRowSelection([other], [selected])
  })

  test('the copy source lists stored versions of the picked project and says when they fail to load', async ({
    page,
    api,
    projectName,
  }) => {
    const otherProject = await api.createProject()
    try {
      // the page alone gets these answers: only the first project has a version that is not installed
      let otherStatus = 500
      await page.route(
        (url) => url.pathname === '/api/addons/core/settingsVersions',
        (route) => {
          const project = new URL(route.request().url()).searchParams.get('project_name')
          return project === otherProject
            ? route.fulfill({ status: otherStatus, json: { code: otherStatus, detail: 'No luck' } })
            : route.fulfill({ json: { versions: ['0.0.1'] } })
        },
      )

      const { copySettings, options, openDialog, openVersions } = projectCopyDialog(
        page,
        projectName,
      )
      const notInstalled = options.getByText('Core 0.0.1 (not installed)')
      const warning = copySettings.locator('[data-tooltip^="Unable to load versions"]')
      const pickOtherProject = async () => {
        await copySettings.getByRole('button').filter({ hasText: projectName }).first().click()
        await options.getByText(otherProject, { exact: true }).click()
      }

      await openDialog()
      await openVersions()
      await expect(notInstalled).toBeVisible()
      await expect(warning).toBeHidden()
      await page.keyboard.press('Escape')

      await pickOtherProject()
      await expect(warning).toHaveAttribute('data-tooltip', /No luck/)
      await openVersions()
      await expect(options.getByText(/^Core \d/).first()).toBeVisible()
      await expect(notInstalled).toHaveCount(0)

      // a server without the endpoint is not a failure
      otherStatus = 405
      await openDialog()
      const answered = page.waitForResponse(
        (response) => response.url().includes('settingsVersions') && response.status() === 405,
      )
      await pickOtherProject()
      await answered
      await openVersions()
      await expect(options.getByText(/^Core \d/).first()).toBeVisible()
      await expect(warning).toHaveCount(0)
    } finally {
      await page.close()
      await api.deleteProject(otherProject)
    }
  })

  test('copies and saves project overrides from an uninstalled Core version', async ({
    page,
    api,
    projectName,
  }) => {
    const version = await requireAddon(api, 'core')
    const endpoint = await api.request.get('/api/addons/core/settingsVersions')
    test.skip([404, 405].includes(endpoint.status()), 'requires stored settings versions support')
    await expect(endpoint).toBeOK()

    // Seed only the disposable project. No addon package needs to be installed or removed.
    const current = await api.getAddonSettings('core', version, projectName)
    const interval = current.update_check_interval === 42 ? 43 : 42
    await api.put(`/api/addons/core/0.0.1/rawOverrides/${projectName}`, {
      update_check_interval: interval,
    })

    const { copySettings, options, openDialog, openVersions } = projectCopyDialog(page, projectName)
    await openDialog()
    await openVersions()
    await options.getByText('Core 0.0.1 (not installed)').click()
    const change = copySettings.getByRole('row').filter({ hasText: 'update_check_interval' })
    await expect(change.getByRole('cell').last()).toHaveText(String(interval))
    await copySettings.getByRole('button', { name: 'Copy selected settings' }).click()
    await page.getByRole('button', { name: 'Save Changes' }).click()
    await expect(toast(page, 'Settings saved')).toBeVisible()
    const saved = await api.getAddonSettings('core', version, projectName)
    expect(saved.update_check_interval).toBe(interval)
  })

  test('a missing source reports the error and lets the user compare another version', async ({
    page,
    projectName,
  }) => {
    const { copySettings, options, openDialog, openVersions } = projectCopyDialog(page, projectName)
    await page.route('**/api/addons/core/settingsVersions*', (route) =>
      route.fulfill({ json: { versions: ['0.0.1', '0.0.2'] } }),
    )
    // Both reads fail for the missing source. The other version has no project overrides.
    await page.route(
      (url) => /^\/api\/addons\/core\/0\.0\.[12]\/(overrides|settings)(\/|$)/.test(url.pathname),
      (route) =>
        route.request().url().includes('/0.0.1/')
          ? route.fulfill({ status: 404, json: { code: 404, detail: 'Core 0.0.1 not found' } })
          : route.fulfill({ json: {} }),
    )

    await openDialog()
    await openVersions()
    await options.getByText('Core 0.0.1 (not installed)').click()
    await expect(copySettings).toContainText('Core 0.0.1 not found')
    await expect(
      copySettings.getByRole('button', { name: /Copy selected settings/ }),
    ).toBeDisabled()

    await openVersions()
    await options.getByText('Core 0.0.2 (not installed)').click()
    await expect(copySettings).toContainText('no overrides to copy')
    await expect(copySettings).not.toContainText('Core 0.0.1 not found')
  })

  test('selecting addons does not break the hooks of the settings search header', async ({
    page,
    api,
  }) => {
    // React only checks hooks and logs these warnings in a development build
    test.skip(!process.env.TEST_DEV_SERVER, 'needs the vite dev server (TEST_DEV_SERVER=1)')
    const hookWarnings: string[] = []
    page.on('console', (msg) => {
      const text = msg.text()
      if (
        /Expected static flag was missing|change in the order of Hooks|Rendered (more|fewer) hooks/.test(
          text,
        )
      )
        hookWarnings.push(text)
    })

    await page.goto('/settings/studio')
    const list = page.locator('.addon-list-table')
    await expect(list).not.toHaveClass(/\bloading\b/)
    const titles = await list
      .locator('tbody tr td:first-child')
      .evaluateAll((tds) => tds.map((td) => td.textContent!.trim()))
    test.skip(titles.length < 2, 'the production bundle needs two addons with settings')
    const [firstTitle, otherTitle] = titles
    const addonRow = (title: string) =>
      list.getByRole('row').filter({ has: page.getByRole('cell', { name: title, exact: true }) })
    const search = page.getByPlaceholder('Search and filter settings')

    // no addon selected: the header is hidden; selecting one shows it
    await expect(search).toBeHidden()
    await addonRow(firstTitle).click()
    await expect(search).toBeVisible()

    // staging without the selected addon empties the selection, which hides the header again;
    // it is served from the production list, so the test needs no staging bundle
    const { addons } = await api.get('/api/addons')
    const firstName = addons.find((a: any) => a.title === firstTitle).name
    await page.route(
      (url) => url.pathname === '/api/settings' && url.searchParams.get('variant') === 'staging',
      async (route) => {
        const url = new URL(route.request().url())
        url.searchParams.set('variant', 'production')
        const response = await route.fetch({ url: url.toString() })
        const data = await response.json()
        data.addons = data.addons.filter((a: any) => a.name !== firstName)
        await route.fulfill({ response, json: data })
      },
    )
    await page.getByRole('button', { name: 'Staging', exact: true }).click()
    await expect(page.getByText('Select an addon to edit its settings')).toBeVisible()
    await expect(search).toBeHidden()

    await addonRow(otherTitle).click()
    await expect(search).toBeVisible()
    expect(hookWarnings).toEqual([])
  })

  test('the changes panel shows the whole revert button of an unsaved change', async ({ page }) => {
    await page.goto('/settings/studio')
    const list = page.locator('.addon-list-table')
    await expect(list).not.toHaveClass(/\bloading\b/)
    const core = list
      .getByRole('row')
      .filter({ has: page.getByRole('cell', { name: 'Core', exact: true }) })
    test.skip(!(await core.count()), 'the production bundle needs the core addon')
    await core.click()

    // the change is never saved
    const field = page.locator('[data-fieldid="root_studio_name"] input')
    await field.click()
    await page.keyboard.press('End')
    await page.keyboard.type('x')
    await page.keyboard.press('Tab')

    const changes = page.locator('.p-treetable')
    const revert = changes.getByRole('button', { name: 'delete', exact: true })
    await expect(revert).toBeVisible()
    const changesBox = (await changes.boundingBox())!
    const revertBox = (await revert.boundingBox())!
    expect(revertBox.x + revertBox.width).toBeLessThanOrEqual(changesBox.x + changesBox.width)
  })

  test('the addon list shows why it could not be loaded', async ({ page }) => {
    // bundles are never changed: the page alone gets the error answers
    let detail = ''
    await page.route(
      (url) => url.pathname === '/api/settings',
      (route) => route.fulfill({ status: 404, json: { code: 404, detail } }),
    )
    const noBundle = page.getByRole('heading', { name: /^No bundle set to/ })

    detail = 'Project bundle __project__demo__production not found'
    await page.goto('/settings/studio')
    await expect(page.getByRole('heading', { name: detail })).toBeVisible()
    await expect(noBundle).toHaveCount(0)

    // only a missing studio bundle reads as one
    detail = 'Bundle not found'
    await page.reload()
    await expect(page.getByRole('heading', { name: 'No bundle set to production' })).toBeVisible()
  })

  test('the settings search takes special characters as text and says when nothing matches', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto('/settings/studio')
    const list = page.locator('.addon-list-table')
    await expect(list).not.toHaveClass(/\bloading\b/)
    const core = list
      .getByRole('row')
      .filter({ has: page.getByRole('cell', { name: 'Core', exact: true }) })
    test.skip(!(await core.count()), 'the production bundle needs the core addon')
    await core.click()

    const panel = page.locator('[data-addon-settings="core"]')
    const studioCode = panel.locator('[data-schema-id="root_studio_code"]')
    const interval = panel.locator('[data-schema-id="root_update_check_interval"]')
    await expect(studioCode).toBeVisible()
    test.skip(!(await interval.count()), 'core needs the "Update check interval (minutes)" setting')
    const search = page.getByPlaceholder('Search and filter settings')
    const noResults = page.getByText('No settings found for the current search')

    // "(" and "+" are not regular expression syntax here
    await search.fill('interval (minutes')
    await expect(interval).toBeVisible()
    await expect(studioCode).toBeHidden()

    await search.fill('no such setting +')
    await expect(noResults).toBeVisible()

    await search.fill('')
    await expect(noResults).toBeHidden()
    await expect(studioCode).toBeVisible()
    expect(errors).toEqual([])
  })
})
