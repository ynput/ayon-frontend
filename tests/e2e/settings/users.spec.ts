import { expect, test } from '../fixtures'
import { dialog, formRow, menuItem, signInAs, toast, uniqueName } from '@ynput/ayon-e2e'
import { requireAddon, withoutPowerLicense, withPowerpackVersion } from '../support/addons'
import { apiAs } from '../support/api'
import { withUserAttributes } from '../support/userAttributes'
import { answerConfirm, expectConfirm, recordChanges } from '../support/confirm'
import { UsersSettingsPage } from '../pages/UsersSettingsPage'
import { LoginPage } from '../pages/LoginPage'
import { ExportDialog } from '../pages/ExportDialog'
import { requireTableExport } from '../tableExport/requireTableExport'
import { randomBytes } from 'crypto'
import type { Locator } from '@playwright/test'
import { pickSummary, readMainCount, summaryCell } from '../support/summary'

test.describe('users settings', () => {
  test('create a user who can then log in', async ({ page, api, browser }) => {
    const name = uniqueName('newuser')
    const password = `Pw-${randomBytes(12).toString('base64url')}`
    try {
      const users = new UsersSettingsPage(page)
      await users.goto()
      await users.createUser({ name, password })

      await users.filter(name)
      await expect(users.row(name)).toBeVisible()
      const user = await api.getUser(name)
      expect(user.data.isAdmin).toBeFalsy()
      expect(user.active).toBe(true)

      // the password set in the dialog works
      const context = await browser.newContext({ storageState: { cookies: [], origins: [] } })
      const login = new LoginPage(await context.newPage())
      await login.goto()
      await login.login(name, password)
      await expect(login.userMenuButton).toBeVisible()
      await context.close()
    } finally {
      await api.deleteUser(name)
    }
  })

  test('delete a user that is not selected from its context menu', async ({
    page,
    api,
    createUser,
  }) => {
    const keep = await createUser()
    const target = await createUser()
    const users = new UsersSettingsPage(page)
    await users.goto()
    await users.select(keep.name)

    await users.openContextMenu(target.name)

    await users.expectSelected(keep.name)
    await users.expectSelected(target.name, false)

    await users.deleteUserFromMenu(target.name)

    await expect(users.row(target.name)).toBeHidden()
    await expect(users.row(keep.name)).toBeVisible()
    await expect.poll(() => api.userExists(target.name)).toBe(false)
    expect(await api.userExists(keep.name)).toBe(true)
  })

  test('deleting the API key of a service user asks first', async ({ page, api, createUser }) => {
    const { name } = await createUser()
    await api.patch(`/api/users/${name}`, { data: { isService: true } })
    await api.patch(`/api/users/${name}/password`, { apiKey: randomBytes(16).toString('hex') })
    const keyPreview = async () => (await api.getUser(name)).data.apiKeyPreview
    const preview = await keyPreview()
    expect(preview).toBeTruthy()
    const users = new UsersSettingsPage(page)
    await users.goto()
    await users.select(name)
    const changes = recordChanges(page, /\/password$/)

    await users.askDeleteApiKey()
    await expectConfirm(page, {
      header: 'Delete Service Key',
      message: 'Are you sure? This cannot be undone',
      cancel: 'Cancel',
      confirm: 'Delete',
    })
    await answerConfirm(page, 'Escape')
    await expect(users.apiKeyField(preview)).toBeVisible()
    expect(await keyPreview()).toBe(preview)
    expect(changes).toEqual([])

    await users.askDeleteApiKey()
    await answerConfirm(page, 'Delete')

    await expect(toast(page, 'Service Key deleted')).toBeVisible()
    await expect(users.apiKeyField('Generate new key...')).toBeVisible()
    await users.expectSelected(name)
    expect(await keyPreview()).toBeFalsy()
    expect(changes).toEqual([`PATCH /api/users/${name}/password`])
  })

  test('delete several users at once', async ({ page, api, createUser }) => {
    const first = await createUser()
    const second = await createUser()
    const keep = await createUser()
    const users = new UsersSettingsPage(page)
    await users.goto()

    await users.select(first.name)
    await users.addToSelection(second.name)
    await users.deleteSelectedUsers(second.name, 2)

    await expect(users.row(first.name)).toBeHidden()
    await expect(users.row(second.name)).toBeHidden()
    await expect(users.row(keep.name)).toBeVisible()
    await expect.poll(() => api.userExists(first.name)).toBe(false)
    await expect.poll(() => api.userExists(second.name)).toBe(false)
    expect(await api.userExists(keep.name)).toBe(true)
  })

  test('set a password from the context menu of a user that is not selected', async ({
    page,
    browser,
    createUser,
  }) => {
    const selectedA = await createUser()
    const selectedB = await createUser()
    const target = await createUser()
    const newPassword = `pw_${randomBytes(12).toString('hex')}A1!`
    const users = new UsersSettingsPage(page)
    await users.goto()
    await users.select(selectedA.name)
    await users.addToSelection(selectedB.name)

    await users.openContextMenu(target.name)

    await users.expectSelected(selectedA.name)
    await users.expectSelected(selectedB.name)
    await users.expectSelected(target.name, false)

    await users.setPasswordFromMenu(target.name, newPassword)

    await users.expectSelected(target.name)
    await users.expectSelected(selectedA.name, false)
    await users.expectSelected(selectedB.name, false)

    const { context } = await signInAs(browser, target.name, newPassword)
    await context.close()
    for (const user of [selectedA, selectedB]) {
      const userApi = await apiAs(test.info(), user.name, user.password)
      try {
        expect((await userApi.get('/api/users/me')).name).toBe(user.name)
      } finally {
        await userApi.dispose()
      }
    }
  })

  test('a deactivated user can no longer log in', async ({ page, api, browser, createUser }) => {
    const user = await createUser()
    const users = new UsersSettingsPage(page)
    await users.goto()
    await users.select(user.name)

    await users.setActive(false)
    await users.save()

    await expect.poll(async () => (await api.getUser(user.name)).active).toBe(false)
    await expect(users.activeRow.getByRole('checkbox')).not.toBeChecked()

    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } })
    try {
      const login = new LoginPage(await context.newPage())
      await login.goto()
      await login.login(user.name, user.password)
      await expect(
        login.page.getByRole('alert').filter({ hasText: 'User is not active' }),
      ).toBeVisible()
      await expect(login.userMenuButton).toBeHidden()
    } finally {
      await context.close()
    }
  })

  test('promote a user to manager', async ({ page, api, createUser }) => {
    const user = await createUser()
    const users = new UsersSettingsPage(page)
    await users.goto()
    await users.select(user.name)

    await users.setAccessLevel('Manager')
    await users.save()

    await expect.poll(async () => (await api.getUser(user.name)).data.isManager).toBe(true)
    expect((await api.getUser(user.name)).data.isAdmin).toBeFalsy()
    await expect(users.row(user.name)).toContainText('Manager')
  })

  test('pick the access level with the keyboard', async ({ page, api, createUser }) => {
    const user = await createUser()
    const users = new UsersSettingsPage(page)
    await users.goto()
    await users.select(user.name)
    const level = (name: 'User' | 'Manager') => users.accessLevelButton(name)
    await level('User').focus()

    await page.keyboard.press('Tab')
    await page.keyboard.press('Space')
    await expect(level('Manager')).toHaveAttribute('aria-pressed', 'true')
    await expect(level('User')).toHaveAttribute('aria-pressed', 'false')
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Enter')
    await expect(level('User')).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(level('Manager')).toHaveAttribute('aria-pressed', 'true')
    await users.save()

    await expect.poll(async () => (await api.getUser(user.name)).data.isManager).toBe(true)
  })

  test('typing in the filter keeps unsaved changes in the user panel', async ({
    page,
    createUser,
  }) => {
    const user = await createUser()
    const users = new UsersSettingsPage(page)
    await users.goto()
    await users.select(user.name)
    await users.setActive(false)

    await users.filter(user.name)
    await expect(users.row(user.name)).toBeVisible()
    await expect(users.activeRow.getByRole('checkbox')).not.toBeChecked()
  })

  test('the toolbar is one row, and invites are in the menu of the users', async ({
    page,
    api,
    createUser,
  }) => {
    const prefix = uniqueName('invite')
    const [a, b] = ['a', 'b'].map((letter) => `${prefix}_${letter}`)
    for (const name of [a, b]) {
      await createUser({ name })
      await api.patch(`/api/users/${name}`, { attrib: { email: `${name}@example.com` } })
    }
    const users = new UsersSettingsPage(page)
    await page.setViewportSize({ width: 1280, height: 800 })
    await users.goto({ filter: prefix })

    const middle = async (locator: Locator) => {
      const box = await locator.boundingBox()
      return Math.round(box!.y + box!.height / 2)
    }
    const row = await middle(users.filterBar.root)
    for (const name of ['Add new user', 'Add service user', 'Licenses', 'Customize']) {
      const difference = Math.abs((await middle(page.getByRole('button', { name }))) - row)
      expect(difference, name).toBeLessThanOrEqual(2)
    }
    await expect(page.getByRole('button', { name: 'Send invite' })).toHaveCount(0)

    await users.select(a)
    await users.addToSelection(b)
    await users.openContextMenu(b)
    await menuItem(page, 'Invite').click()
    const invite = dialog(page, 'Invite users to AYON by email')
    await expect(invite.getByRole('button', { name: 'Send 2 invites' })).toBeEnabled()
    await invite.getByRole('button', { name: 'Cancel' }).click()
    await expect(invite).toBeHidden()
  })

  test('move and extend the selection with the arrow keys', async ({ page, createUser }) => {
    const prefix = uniqueName('keys')
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((letter) => `${prefix}_${letter}`)
    for (const name of [a, b, c, d]) await createUser({ name })
    const users = new UsersSettingsPage(page)
    await users.goto({ filter: prefix })
    await users.select(a)

    await page.keyboard.press('ArrowDown')
    await users.expectOnlySelected([b], [a, c, d])

    await page.keyboard.press('Shift+ArrowDown')
    await page.keyboard.press('Shift+ArrowDown')
    await users.expectOnlySelected([b, c, d], [a])
    await expect(page.getByText('3 Users Selected')).toBeVisible()

    await page.keyboard.press('Shift+ArrowUp')
    await users.expectOnlySelected([b, c], [a, d])

    // a ctrl click on a selected user takes it out, and the arrow keys go on from there
    await users.row(b).click({ modifiers: ['ControlOrMeta'] })
    await users.expectOnlySelected([c], [a, b, d])
    await page.keyboard.press('ArrowUp')
    await users.expectOnlySelected([a], [b, c, d])
  })

  test('the sort is kept after a reload', async ({ page, createUser }) => {
    const prefix = uniqueName('sort')
    const [a, b, c] = ['a', 'b', 'c'].map((letter) => `${prefix}_${letter}`)
    await createUser({ name: a })
    await createUser({ name: b, isManager: true })
    await createUser({ name: c })
    const users = new UsersSettingsPage(page)
    await users.goto({ filter: prefix })
    await expect.poll(() => users.visibleNames()).toEqual([a, b, c])

    await users.sort('Username', 'ascending')
    await users.sort('Username', 'descending')
    await expect.poll(() => users.visibleNames()).toEqual([c, b, a])
    await page.reload()
    await expect.poll(() => users.visibleNames()).toEqual([c, b, a])

    // managers before users
    await users.sort('Access level', 'ascending')
    await expect.poll(async () => (await users.visibleNames())[0]).toBe(b)
    await page.reload()
    await expect.poll(async () => (await users.visibleNames())[0]).toBe(b)
    await users.sort('Access level', 'descending')
    await expect.poll(async () => (await users.visibleNames())[2]).toBe(b)
  })

  test('filter by a field, on the server', async ({ page, createUser }) => {
    const prefix = uniqueName('fields')
    const [a, b, c] = ['a', 'b', 'c'].map((letter) => `${prefix}_${letter}`)
    await createUser({ name: a })
    await createUser({ name: b, isManager: true })
    await createUser({ name: c, isManager: true })
    const users = new UsersSettingsPage(page)
    await users.goto({ filter: prefix })
    await expect.poll(() => users.visibleNames()).toEqual([a, b, c])

    await users.filterBar.add('Access level', 'Manager')
    await users.filterBar.close()
    await users.filterBar.expectChip('Access level', 'Manager')
    await expect.poll(() => users.visibleNames()).toEqual([b, c])

    // a user that stops matching leaves the table but stays selected, with its details
    await users.select(b)
    await users.setAccessLevel('User')
    await users.save()
    await expect.poll(() => users.visibleNames()).toEqual([c])
    await expect(users.accessLevelButton('User')).toHaveAttribute('aria-pressed', 'true')

    await users.filterBar.remove('Access level')
    await expect.poll(() => users.visibleNames()).toEqual([a, b, c])
    await users.expectSelected(b)
  })

  test('show, sort and filter by user attributes', async ({ page, api, createUser }) => {
    const id = randomBytes(4).toString('hex')
    const attributes = {
      level: { title: `Level ${id}`, type: 'integer' },
      site: {
        title: `Site ${id}`,
        type: 'string',
        enum: ['Rome', 'Oslo'].map((label) => ({ value: label.toLowerCase(), label })),
      },
      start: { title: `Start ${id}`, type: 'datetime' },
      tags: { title: `Skills ${id}`, type: 'list_of_strings' },
    }
    // "tags": the type tells how to filter, not the name
    const attributeName = (key: string) => `e2etags${key}${id}`
    const prefix = uniqueName('attrib')
    const [a, b, c] = ['a', 'b', 'c'].map((letter) => `${prefix}_${letter}`)
    const values = {
      [a]: { level: 10, site: 'oslo', start: '2026-02-01T12:00:00Z', tags: ['comp', 'fx'] },
      [b]: { level: 9, site: 'rome', start: '2026-01-01T12:00:00Z', tags: ['comp'] },
      [c]: {},
    }
    const definitions = Object.entries(attributes).map(([key, data]) => ({
      name: attributeName(key),
      ...data,
    }))
    await withUserAttributes(api, definitions, async () => {
      for (const [name, attrib] of Object.entries(values)) {
        await createUser({ name })
        await api.patch(`/api/users/${name}`, {
          attrib: Object.fromEntries(
            Object.entries(attrib).map(([key, value]) => [attributeName(key), value]),
          ),
        })
      }
      const { level, site, start, tags } = attributes
      const users = new UsersSettingsPage(page)
      await users.goto({ filter: prefix })

      // hidden until someone adds them
      expect(await users.columnNames()).not.toContain(level.title)
      await users.showAttributeColumns(level.title, site.title, start.title, tags.title)
      await expect(await users.cell(a, level.title)).toHaveText('10')
      await expect(await users.cell(a, site.title)).toHaveText('Oslo')
      await expect(await users.cell(a, start.title)).toContainText('1 Feb 2026')
      await expect(await users.cell(a, tags.title)).toContainText('comp, fx')
      await expect(await users.cell(c, site.title)).toHaveText('')

      // numbers as numbers, options in their order, no value last
      await users.sort(level.title, 'ascending')
      await expect.poll(() => users.visibleNames()).toEqual([b, a, c])
      await users.sort(level.title, 'descending')
      await expect.poll(() => users.visibleNames()).toEqual([c, a, b])
      await users.sort(site.title, 'ascending')
      await expect.poll(() => users.visibleNames()).toEqual([b, a, c])

      await users.filterBar.add(site.title, 'Oslo')
      await users.filterBar.close()
      await users.filterBar.expectChip(site.title, 'Oslo')
      await expect.poll(() => users.visibleNames()).toEqual([a])

      // the columns, sort and filter are part of the view
      await expect
        .poll(async () => {
          const { settings } = await api.get('/api/views/users/working')
          return JSON.stringify(settings.filter ?? {}).includes(attributeName('site'))
        })
        .toBe(true)
      await page.reload()
      await users.expectLoaded()
      await expect.poll(() => users.visibleNames()).toEqual([a])
      await users.filterBar.expectChip(site.title, 'Oslo')
      expect(await users.columnNames()).toContain(level.title)
      await expect(users.header(site.title)).toHaveAttribute('aria-sort', 'ascending')

      // a view can outlive its attributes
      await users.filterBar.remove(site.title)
      await expect.poll(() => users.visibleNames()).toEqual([b, a, c])
      await users.filterBar.add(site.title, 'Rome')
      await users.filterBar.close()
      await expect.poll(() => users.visibleNames()).toEqual([b])
      await api.delete(`/api/attributes/${attributeName('site')}`)
      await page.reload()
      await users.expectLoaded()
      await expect.poll(() => users.visibleNames()).toEqual([a, b, c])
      expect(await users.columnNames()).not.toContain(site.title)
    })
  })

  test.describe('summary of the columns', () => {
    test('counts the users the filter finds, by column', async ({ page, api, createUser }) => {
      await requireAddon(api, 'powerpack', { license: true, minVersion: '1.10.2' })
      const prefix = uniqueName('summary')
      const [a, b, c] = ['a', 'b', 'c'].map((letter) => `${prefix}_${letter}`)
      await createUser({ name: a })
      await createUser({ name: b, isManager: true })
      await createUser({ name: c, isManager: true })
      await api.patch(`/api/users/${a}`, { active: false, attrib: { fullName: '' } })
      await page.route('**/api/auth/pools', (route) =>
        route.fulfill({
          json: ['Artists', 'Freelancers'].map((label, i) => ({
            ...{ id: `pool${i}`, label, type: 'fixed', valid: true, note: '', exp: 0 },
            ...{ used: 3 + i, max: 10 },
          })),
        }),
      )
      const users = new UsersSettingsPage(page)
      await users.goto({ filter: prefix })
      const cell = (id: string) => summaryCell(users.table, id)

      expect(await readMainCount(users.table)).toEqual({ user: 3 })
      await expect(cell('active')).toContainText('2')
      await expect(cell('userPool')).toContainText('7/20')
      // the numbers are no longer in the toolbar
      await expect(page.getByText('Total users')).toHaveCount(0)

      await cell('active').hover()
      await expect(cell('active')).toContainText('Checked267%Not checked133%')
      await cell('accessLevel').hover()
      await expect(cell('accessLevel')).toContainText('Manager267%User133%')
      await cell('userPool').hover()
      await expect(cell('userPool')).toContainText('Artists3/10Freelancers4/10')

      await users.select(a)
      await expect(cell('name')).toContainText('1selected')

      await users.filterBar.add('Access level', 'Manager')
      await users.filterBar.close()
      await expect(cell('name')).toContainText('2users')
      await cell('active').hover()
      await expect(cell('active')).toContainText('Checked2100%')

      // nobody found: the licenses still count everyone
      await users.filterBar.add('Active', 'No')
      await users.filterBar.close()
      await expect(cell('name')).toContainText('0users')
      await expect(cell('userPool')).toContainText('7/20')
      await users.filterBar.remove('Active')

      // the other columns show one that someone picks, which the view keeps
      await users.filterBar.remove('Access level')
      await expect(cell('fullName')).toHaveText('—')
      await pickSummary(cell('fullName'), 'Filled')
      await expect(cell('fullName')).toContainText('2filled')
      await users.resizeColumn('Full name', 40)
      await expect
        .poll(async () => {
          const { settings } = await api.get('/api/views/users/working')
          const column = settings.columns?.find(({ name }: { name: string }) => name === 'fullName')
          return [column?.summary, !!column?.width]
        })
        .toEqual(['filled', true])
      await page.reload()
      await users.expectLoaded()
      await expect(cell('fullName')).toContainText('2filled')
    })

    test('summarizes user attributes by their type', async ({ page, api, createUser }) => {
      await requireAddon(api, 'powerpack', { license: true, minVersion: '1.10.2' })
      const id = randomBytes(4).toString('hex')
      const attribute = (key: string, data: { type: string; enum?: any[] }) => ({
        name: `e2e${key}${id}`,
        title: `${key} ${id}`,
        ...data,
      })
      const level = attribute('level', { type: 'integer' })
      const remote = attribute('remote', { type: 'boolean' })
      const site = attribute('site', {
        type: 'string',
        enum: ['Rome', 'Oslo'].map((label) => ({ value: label.toLowerCase(), label })),
      })
      const phone = attribute('phone', { type: 'string' })
      // a number with options shows them, not a sum
      const grade = attribute('grade', {
        type: 'integer',
        enum: [1, 2].map((value) => ({ value, label: `Grade ${value}` })),
      })
      const prefix = uniqueName('attribsum')
      const values = [[10, true, 'rome', '123', 2], [5, false, 'oslo'], [], [], []]
      const definitions = [level, remote, site, phone, grade]

      await withUserAttributes(api, definitions, async () => {
        for (const [i, row] of values.entries()) {
          await createUser({ name: `${prefix}_${i}` })
          await api.patch(`/api/users/${prefix}_${i}`, {
            attrib: Object.fromEntries(row.map((value, j) => [definitions[j].name, value])),
          })
        }
        const users = new UsersSettingsPage(page)
        await users.goto({ filter: prefix })
        await users.showAttributeColumns(...definitions.map(({ title }) => title))
        const cell = ({ name }: { name: string }) => summaryCell(users.table, `attrib_${name}`)
        const pick = (attribute: { name: string }, option: string) =>
          pickSummary(cell(attribute), option)

        await pick(level, 'Sum')
        await expect(cell(level)).toContainText('15sum')
        await pick(level, 'Average')
        await expect(cell(level)).toContainText('7.5avg')
        await pick(remote, 'Not checked')
        // not set is not checked
        await expect(cell(remote)).toContainText('4not checked(80%)')
        await pick(phone, 'Empty')
        await expect(cell(phone)).toContainText('4empty(80%)')
        await pick(site, 'Breakdown')
        await users.header('Username').hover()
        await cell(site).hover()
        await expect(cell(site)).toContainText('Rome120%Oslo120%Empty360%')
        await pick(grade, 'Breakdown')
        await users.header('Username').hover()
        await cell(grade).hover()
        await expect(cell(grade)).toContainText('Grade 2120%Empty480%')
      })
    })

    test('without a Power Pack license it opens what Power Pack offers', async ({
      page,
      createUser,
    }) => {
      await withoutPowerLicense(page)
      const name = uniqueName('nosummary')
      await createUser({ name })
      const users = new UsersSettingsPage(page)
      await users.goto({ filter: name })
      await expect(users.row(name)).toBeVisible()
      await expect(users.table.locator('tfoot td')).toHaveCount(1)
      await users.table.getByRole('button', { name: 'statistics with Power Pack' }).click()
      await expect(page.getByRole('heading', { name: 'Column Summaries' })).toBeVisible()
    })

    test('an older Power Pack asks for an update, admins can open it in the market', async ({
      page,
      api,
      browser,
      createUser,
    }) => {
      await requireAddon(api, 'powerpack', { license: true })
      await withPowerpackVersion(page, '1.10.1')
      const name = uniqueName('oldsummary')
      await createUser({ name })
      const users = new UsersSettingsPage(page)
      await users.goto({ filter: name })
      await expect(users.row(name)).toBeVisible()
      await expect(users.table.locator('tfoot')).toContainText(
        'Update Power Pack to 1.10.2 or newer to see total users and other statistics (installed: 1.10.1)',
      )
      // no half empty row of summaries
      await expect(users.table.locator('tfoot td')).toHaveCount(1)
      await users.table.getByRole('link', { name: 'Open in Market' }).click()
      await expect(page).toHaveURL(/\/market\?selected=powerpack/)

      // the market is only for admins
      const manager = await createUser({ isManager: true })
      const { context, page: managerPage } = await signInAs(browser, manager.name, manager.password)
      try {
        await withPowerpackVersion(managerPage, '1.10.1')
        const managerUsers = new UsersSettingsPage(managerPage)
        await managerUsers.goto({ filter: name })
        await expect(managerUsers.table.locator('tfoot')).toContainText('Update Power Pack')
        await expect(managerPage.getByRole('link', { name: 'Open in Market' })).toHaveCount(0)
      } finally {
        await context.close()
      }
    })

    test('a newer Power Pack that is installed but not in the bundle points to the bundle', async ({
      page,
      api,
      browser,
      createUser,
    }) => {
      await requireAddon(api, 'powerpack', { license: true })
      const versions = ['1.10.1', '1.10.2', '1.10.10']
      const message =
        'Power Pack 1.10.10 is installed. Update the production bundle to use it to see total users and other statistics (in use: 1.10.1)'
      await withPowerpackVersion(page, '1.10.1', versions)
      const name = uniqueName('bundlesummary')
      await createUser({ name })
      const users = new UsersSettingsPage(page)
      await users.goto({ filter: name })
      await expect(users.table.locator('tfoot')).toContainText(message)
      await expect(users.table.getByRole('link', { name: 'Open in Market' })).toHaveCount(0)

      // a copy of the production bundle, not saved yet, with the new version picked
      await users.table.getByRole('link', { name: 'Update bundle' }).click()
      await expect(page.getByLabel('Bundle name')).toBeVisible()
      const powerpack = page
        .getByRole('grid', { name: 'Addons' })
        .getByRole('row')
        .filter({ hasText: '1.10.10' })
      await expect(powerpack).toHaveCount(1)
      await expect(powerpack).toHaveAttribute('aria-selected', 'true')

      // the bundles are only for admins
      const manager = await createUser({ isManager: true })
      const { context, page: managerPage } = await signInAs(browser, manager.name, manager.password)
      try {
        await withPowerpackVersion(managerPage, '1.10.1', versions)
        const managerUsers = new UsersSettingsPage(managerPage)
        await managerUsers.goto({ filter: name })
        await expect(managerUsers.table.locator('tfoot')).toContainText(message)
        await expect(managerPage.getByRole('link', { name: 'Update bundle' })).toHaveCount(0)
      } finally {
        await context.close()
      }
    })
  })

  test('a custom range of dates and typed numbers filter by user attributes', async ({
    page,
    api,
    createUser,
  }) => {
    const id = randomBytes(4).toString('hex')
    const date = { name: `e2edate${id}`, title: `Joined ${id}`, type: 'datetime' }
    const rate = { name: `e2erate${id}`, title: `Rate ${id}`, type: 'float' }
    const prefix = uniqueName('range')
    // the range calendar opens on this month
    const month = new Date().toISOString().slice(0, 8)
    const [early, middle] = ['early', 'middle'].map((name) => `${prefix}_${name}`)
    await withUserAttributes(api, [date, rate], async () => {
      await createUser({ name: early })
      await createUser({ name: middle })
      await api.patch(`/api/users/${early}`, {
        attrib: { [date.name]: `${month}05T12:00:00Z`, [rate.name]: 1.5 },
      })
      await api.patch(`/api/users/${middle}`, {
        attrib: { [date.name]: `${month}15T12:00:00Z`, [rate.name]: 2.5 },
      })
      const users = new UsersSettingsPage(page)
      await users.goto({ filter: prefix })
      await expect.poll(() => users.visibleNames()).toEqual([early, middle])

      await users.filterBar.add(date.title, 'Custom range...')
      const range = dialog(page, date.title)
      const day = (name: RegExp) => range.getByRole('grid').first().getByRole('gridcell', { name })
      await day(/ 10th, /).click()
      await day(/ 20th, /).click()
      await range.getByRole('button', { name: 'Confirm' }).click()
      await expect(range).toBeHidden()
      await expect.poll(() => users.visibleNames()).toEqual([middle])
      await users.filterBar.remove(date.title)

      await users.filterBar.addTyped(rate.title, '1.5')
      await users.filterBar.close()
      await expect.poll(() => users.visibleNames()).toEqual([early])

      // an excluded range (Power Pack) of a saved view stays the same when another filter is added
      const outside = {
        operator: 'or',
        conditions: [
          { key: `attrib.${date.name}`, operator: 'lte', value: `${month}10T00:00:00.000Z` },
          { key: `attrib.${date.name}`, operator: 'gte', value: `${month}20T00:00:00.000Z` },
        ],
      }
      await api.post('/api/views/users', {
        label: 'Working',
        working: true,
        settings: { filter: { operator: 'and', conditions: [outside] } },
      })
      await page.reload()
      await users.expectLoaded()
      await expect(users.filterBar.chip(date.title)).toBeVisible()
      await users.filterBar.search(prefix)
      await users.filterBar.close()
      await expect.poll(() => users.visibleNames()).toEqual([early])
    })
  })

  test('filter by user attributes with lists, yes or no and whole numbers', async ({
    page,
    api,
    createUser,
  }) => {
    // no digits: the filter list also finds a typed number in the titles
    const id = randomBytes(4)
      .toString('hex')
      .replace(/\d/g, (digit) => 'ghijklmnop'[Number(digit)])
    const skills = { name: `e2eskills${id}`, title: `Skills ${id}`, type: 'list_of_strings' }
    const floors = { name: `e2efloors${id}`, title: `Floors ${id}`, type: 'list_of_integers' }
    const remote = { name: `e2eremote${id}`, title: `Remote ${id}`, type: 'boolean' }
    const level = { name: `e2elevel${id}`, title: `Level ${id}`, type: 'integer' }
    const prefix = uniqueName('lists')
    const [a, b] = ['a', 'b'].map((letter) => `${prefix}_${letter}`)
    await withUserAttributes(api, [skills, floors, remote, level], async () => {
      await createUser({ name: a })
      await createUser({ name: b })
      await api.patch(`/api/users/${a}`, {
        attrib: {
          [skills.name]: ['comp', 'fx'],
          [floors.name]: [2, 3],
          [remote.name]: true,
          [level.name]: 9,
        },
      })
      await api.patch(`/api/users/${b}`, {
        attrib: { [skills.name]: ['comp'], [floors.name]: [3], [level.name]: 90 },
      })
      const users = new UsersSettingsPage(page)
      await users.goto({ filter: prefix })
      await expect.poll(() => users.visibleNames()).toEqual([a, b])

      for (const [title, text, expected] of [
        [skills.title, 'fx', [a]],
        [skills.title, 'comp', [a, b]],
        [floors.title, '2', [a]],
        [level.title, '9', [a]],
      ] as const) {
        await test.step(`${title}: ${text}`, async () => {
          await users.filterBar.addTyped(title, text)
          await users.filterBar.close()
          await users.filterBar.expectChip(title, `: ${text}`)
          await expect.poll(() => users.visibleNames()).toEqual(expected)
          await users.filterBar.remove(title)
          await expect.poll(() => users.visibleNames()).toEqual([a, b])
        })
      }

      // not set is the same as no
      for (const [answer, expected] of [
        ['Yes', [a]],
        ['No', [b]],
      ] as const) {
        await users.filterBar.add(remote.title, answer)
        await users.filterBar.close()
        await expect.poll(() => users.visibleNames()).toEqual(expected)
        await users.filterBar.remove(remote.title)
      }

      // text that is not a number is no filter, rather than a filter by the 9 in it
      await users.filterBar.addTyped(level.title, '9x')
      await users.filterBar.close()
      await expect(users.filterBar.chip(level.title)).toBeHidden()
      await expect.poll(() => users.visibleNames()).toEqual([a, b])
    })
  })

  test.describe('ready-made date ranges of user attributes', () => {
    const id = randomBytes(4).toString('hex')
    const joined = { name: `e2ejoined${id}`, title: `Joined ${id}`, type: 'datetime' }

    test('filter by a range that moves with the day', async ({ page, api, createUser }) => {
      await requireAddon(api, 'powerpack', { license: true })
      const prefix = uniqueName('presets')
      const [now, past] = ['now', 'past'].map((name) => `${prefix}_${name}`)
      await withUserAttributes(api, [joined], async () => {
        await createUser({ name: now })
        await createUser({ name: past })
        await api.patch(`/api/users/${now}`, {
          attrib: { [joined.name]: new Date().toISOString() },
        })
        await api.patch(`/api/users/${past}`, {
          attrib: { [joined.name]: '2020-01-15T12:00:00Z' },
        })
        const users = new UsersSettingsPage(page)
        await users.goto({ filter: prefix })
        await expect.poll(() => users.visibleNames()).toEqual([now, past])

        await users.filterBar.add(joined.title, 'This year')
        await users.filterBar.close()
        await users.filterBar.expectChip(joined.title, 'This year')
        await expect.poll(() => users.visibleNames()).toEqual([now])

        // the view keeps the range itself, not the dates it has today
        await expect
          .poll(async () => {
            const { settings } = await api.get('/api/views/users/working')
            return JSON.stringify(settings.filter ?? {})
          })
          .toContain('relative:this-year')
        await page.reload()
        await users.expectLoaded()
        await users.filterBar.expectChip(joined.title, 'This year')
        await expect.poll(() => users.visibleNames()).toEqual([now])
      })
    })

    test('without a Power Pack license they show what it offers', async ({
      page,
      api,
      createUser,
    }) => {
      const user = await createUser()
      await withoutPowerLicense(page)
      await withUserAttributes(api, [joined], async () => {
        const users = new UsersSettingsPage(page)
        await users.goto({ filter: user.name })

        await users.filterBar.add(joined.title, 'This year')

        await expect(page.getByText('Advanced Filters').first()).toBeVisible()
        await expect.poll(() => users.visibleNames()).toEqual([user.name])
      })
    })
  })

  test('an attribute with options from the server shows and filters by their labels', async ({
    page,
    api,
    createUser,
    projectName,
  }) => {
    const id = randomBytes(4).toString('hex')
    const home = {
      name: `e2ehome${id}`,
      title: `Home project ${id}`,
      type: 'string',
      enumResolver: 'projects',
    }
    const label = `Moon Base ${id}`
    await api.patch(`/api/projects/${projectName}`, { label })
    const prefix = uniqueName('resolver')
    const [a, b] = ['a', 'b'].map((letter) => `${prefix}_${letter}`)
    await withUserAttributes(api, [home], async () => {
      await createUser({ name: a })
      await createUser({ name: b })
      await api.patch(`/api/users/${a}`, { attrib: { [home.name]: projectName } })
      const users = new UsersSettingsPage(page)
      await users.goto({ filter: prefix })
      await users.showAttributeColumns(home.title)
      await expect(await users.cell(a, home.title)).toHaveText(label)

      await users.filterBar.add(home.title, label)
      await users.filterBar.close()
      await users.filterBar.expectChip(home.title, label)
      await expect.poll(() => users.visibleNames()).toEqual([a])

      // the chip has the label again once the options are loaded
      await page.reload()
      await users.expectLoaded()
      await users.filterBar.expectChip(home.title, label)
      await expect.poll(() => users.visibleNames()).toEqual([a])
    })
  })

  test('users picked by the url show their details whatever the filter', async ({
    page,
    createUser,
  }) => {
    const user = await createUser()
    const users = new UsersSettingsPage(page)
    await users.goto({ filter: 'no such user' })
    await expect(page.getByText('No users found')).toBeVisible()

    await page.goto(`/settings/users?name=${user.name}`)
    await users.expectLoaded()
    await expect(page.getByText('No users found')).toBeVisible()
    await expect(formRow(page, 'Username').getByRole('textbox')).toHaveValue(user.name)
  })

  test('the default columns, and showing one that is hidden by default', async ({
    page,
    api,
    createUser,
  }) => {
    const user = await createUser()
    const users = new UsersSettingsPage(page)
    await page.setViewportSize({ width: 1500, height: 800 })
    await users.goto({ filter: user.name })
    const { length: poolCount } = await api.get('/api/auth/pools')
    const columns = [
      ...['Active', 'Username', 'Full name', 'Access level'],
      ...(poolCount ? ['License'] : []),
      ...['Email', 'Invitation'],
    ]
    expect(await users.columnNames()).toEqual(columns)
    expect(await users.columnWidth('Active')).toBe(58)
    expect(await users.columnWidth('Username')).toBe(270)

    await users.showColumns('Has password')
    expect(await users.columnNames()).toEqual([...columns, 'Has password'])
    // hiding another one leaves it alone
    await users.hideColumn('Email')
    const shown = [...columns.filter((name) => name !== 'Email'), 'Has password']
    await expect.poll(() => users.columnNames()).toEqual(shown)
    await expect
      .poll(async () => {
        const { settings } = await api.get('/api/views/users/working')
        return settings.columns?.find(({ name }: any) => name === 'email')?.visible
      })
      .toBe(false)
    await page.reload()
    await users.expectLoaded()
    expect(await users.columnNames()).toEqual(shown)
  })

  test('hidden columns and the filter are kept after a reload', async ({
    page,
    api,
    createUser,
  }) => {
    const user = await createUser()
    const users = new UsersSettingsPage(page)
    await users.goto({ filter: user.name })
    await expect.poll(() => users.columnNames()).toContain('Email')

    await users.hideColumn('Email')
    await expect.poll(() => users.columnNames()).not.toContain('Email')
    await expect
      .poll(async () => {
        const { settings } = await api.get('/api/views/users/working')
        return settings.columns?.find(({ name }: any) => name === 'email')?.visible
      })
      .toBe(false)
    await page.reload()
    await users.expectLoaded()
    expect(await users.columnNames()).not.toContain('Email')
    await expect.poll(() => users.visibleNames()).toEqual([user.name])
  })

  test('a table layout from before the views is kept', async ({ browser, createUser }) => {
    // someone who has not opened the page since: there is no view of it yet
    const manager = await createUser({ isManager: true })
    const { context, page } = await signInAs(browser, manager.name, manager.password)
    try {
      await page.evaluate(() =>
        localStorage.setItem(
          'users-table',
          JSON.stringify({ order: ['email', 'name'], sorting: [{ id: 'active', desc: true }] }),
        ),
      )
      const users = new UsersSettingsPage(page)
      await page.goto('/settings/users')
      await users.expectLoaded()
      await expect.poll(async () => (await users.columnNames())[0]).toBe('Email')
      await expect(users.header('Active')).toHaveAttribute('aria-sort', 'descending')

      // it belongs to the view now
      await expect.poll(() => page.evaluate(() => localStorage.getItem('users-table'))).toBeNull()
      await page.reload()
      await users.expectLoaded()
      await expect.poll(async () => (await users.columnNames())[0]).toBe('Email')
      await expect(users.header('Active')).toHaveAttribute('aria-sort', 'descending')
    } finally {
      await context.close()
    }
  })

  test('save the filter, sort and columns as a view and switch back to it', async ({
    page,
    api,
    createUser,
  }) => {
    await requireAddon(api, 'powerpack', { license: true })
    const prefix = uniqueName('view')
    const [a, b] = ['a', 'b'].map((letter) => `${prefix}_${letter}`)
    await createUser({ name: a })
    await createUser({ name: b })
    const users = new UsersSettingsPage(page)
    await users.goto({ filter: prefix })
    await users.sort('Username', 'ascending')
    await users.sort('Username', 'descending')
    await users.hideColumn('Email')
    const viewName = uniqueName('usersview')
    try {
      await users.createView(viewName)

      // other settings go to the working view, the saved one keeps its own
      await users.selectView('Working view')
      await users.filter(a)
      await expect.poll(() => users.visibleNames()).toEqual([a])
      await users.sort('Full name', 'ascending')

      await users.selectView(viewName)
      await expect.poll(() => users.visibleNames()).toEqual([b, a])
      expect(await users.columnNames()).not.toContain('Email')

      await page.reload()
      await users.expectLoaded()
      await expect.poll(() => users.visibleNames()).toEqual([b, a])
    } finally {
      const { views } = await api.get('/api/views/users')
      for (const view of views.filter((view: any) => view.label === viewName)) {
        await api.delete(`/api/views/users/${view.id}`)
      }
    }
  })

  test('the column widths and order are kept after a reload', async ({ page, api, createUser }) => {
    await createUser()
    const users = new UsersSettingsPage(page)
    await users.goto()
    const order = await users.columnNames()
    const width = await users.columnWidth('Email')

    await users.resizeColumn('Email', 80)
    await expect.poll(() => users.columnWidth('Email')).toBe(width + 80)
    await users.reorderColumn('Email', 'Active')
    await expect.poll(() => users.columnNames()).not.toEqual(order)
    const reordered = await users.columnNames()
    await expect
      .poll(async () => {
        const { settings } = await api.get('/api/views/users/working')
        const [first] = settings.columns ?? []
        return first?.name === 'email' && !!first.width
      })
      .toBe(true)

    await page.reload()
    await users.expectLoaded()
    await expect.poll(() => users.columnNames()).toEqual(reordered)
    await expect.poll(() => users.columnWidth('Email')).toBe(width + 80)

    // "Reset to Default" in the views menu takes back both
    await users.resetToDefault()
    await expect.poll(() => users.columnNames()).toEqual(order)
    await expect.poll(() => users.columnWidth('Email')).toBe(width)
  })

  test('the table keeps the widths, order and sort from before it was replaced', async ({
    page,
    createUser,
  }) => {
    const prefix = uniqueName('old')
    const [a, b] = ['a', 'b'].map((letter) => `${prefix}_${letter}`)
    await createUser({ name: a })
    await createUser({ name: b })
    // what the old table saved: fields for columns, and the widths in the order they were shown
    await page.addInitScript(() => {
      if (localStorage.getItem('users-table')) return
      localStorage.setItem(
        'users-datatable',
        JSON.stringify({
          sortField: 'name',
          sortOrder: -1,
          columnOrder: [
            'attrib.email',
            'name',
            'attrib.fullName',
            'userPool',
            'accessLevel',
            'defaultAccessGroups',
            'hasPassword',
            'active',
            'inviteSentAt',
          ],
          columnWidths: '333,222,180,150,120,190,120,80,210',
          tableWidth: '1605px',
        }),
      )
    })
    const users = new UsersSettingsPage(page)
    await users.goto({ filter: prefix })

    await expect
      .poll(async () => (await users.columnNames()).slice(0, 2))
      .toEqual(['Email', 'Username'])
    // Z to A by username
    await expect
      .poll(() => users.visibleNames())
      .toEqual([expect.stringContaining(b), expect.stringContaining(a)])
    await expect.poll(() => users.columnWidth('Email')).toBe(333)
    expect(await page.evaluate(() => localStorage.getItem('users-datatable'))).toBeNull()

    // from here on it is the new table's own
    await users.resizeColumn('Email', 40)
    await expect.poll(() => users.columnWidth('Email')).toBe(373)
    await page.reload()
    await expect.poll(() => users.columnWidth('Email')).toBe(373)
  })

  test.describe('with thousands of users', () => {
    const COUNT = 3000
    const bulkName = (i: number) => `bulk_${String(i).padStart(4, '0')}`
    const last = bulkName(COUNT - 1)

    test.beforeEach(async ({ page }) => {
      // Mocked users: creating this many would take minutes. Answers like the server, page by page.
      let bulk = Array.from({ length: COUNT }, (_, i) => ({
        name: bulkName(i),
        active: true,
        accessGroups: '{}',
        defaultAccessGroups: [],
        allAttrib: JSON.stringify({ fullName: `Bulk ${i}`, email: `${bulkName(i)}@example.com` }),
      }))
      await page.route('**/graphql', async (route) => {
        const { query = '', variables = {} } = route.request().postDataJSON() ?? {}
        if (/query UserStats\b/.test(query)) {
          const count = bulk.filter(({ name }) => name.includes(variables.search ?? '')).length
          const stats = { columnName: 'name', valueFilledCount: count, valueNotFilledCount: 0 }
          return route.fulfill({ json: { data: { users: { fieldStats: [stats] } } } })
        }
        if (!/query (UsersPage|UsersByNames|UserNames)\b/.test(query)) return route.continue()
        const { names, search = '', sortBy = [], first, after = '0' } = variables
        const found = bulk.filter(
          ({ name }) => name.includes(search) && (!names || names.includes(name)),
        )
        if (sortBy[0] === '-name') found.reverse()
        const end = Number(after) + first
        await route.fulfill({
          json: {
            data: {
              users: {
                edges: found.slice(Number(after), end).map((node) => ({ node })),
                pageInfo: { hasNextPage: end < found.length, endCursor: String(end) },
              },
            },
          },
        })
      })
      // deleting a mocked user only removes it from the mocked list
      await page.route('**/api/users/bulk_*', (route) => {
        if (route.request().method() !== 'DELETE') return route.continue()
        const name = new URL(route.request().url()).pathname.split('/').pop()
        bulk = bulk.filter((user) => user.name !== name)
        return route.fulfill({ status: 204 })
      })
    })

    test('find and sort users that are not loaded yet', async ({ page }) => {
      const users = new UsersSettingsPage(page)
      await users.goto({ filter: '' })
      await expect(users.row(bulkName(0))).toBeVisible()

      await users.filter(last)
      await expect.poll(() => users.visibleNames()).toEqual([last])

      await users.filter('')
      await users.sort('Username', 'ascending')
      await users.sort('Username', 'descending')
      await expect.poll(async () => (await users.visibleNames())[0]).toBe(last)
    })

    test('export every user the filter finds, not only the loaded ones', async ({ page, api }) => {
      await requireTableExport(api)
      await requireAddon(api, 'powerpack', { minVersion: '1.7.1' })
      let exported: string[] = []
      await page.route('**/api/addons/powerpack/*/export-users', (route) => {
        exported = route.request().postDataJSON().names
        return route.fulfill({ contentType: 'text/csv', body: 'Username' })
      })
      const users = new UsersSettingsPage(page)
      await users.goto({ filter: 'bulk_' })
      await users.sort('Username', 'ascending')
      await users.sort('Username', 'descending')

      const exporter = new ExportDialog(page)
      await exporter.openFromToolbar()
      await exporter.root.getByRole('button', { name: /^download Export/ }).click()

      await expect.poll(() => exported.length).toBe(COUNT)
      expect(exported).toEqual(Array.from({ length: COUNT }, (_, i) => bulkName(COUNT - 1 - i)))
    })

    test('filter, scroll and shift select', async ({ page }) => {
      const users = new UsersSettingsPage(page)
      await users.goto({ filter: '' })
      await expect(users.row(bulkName(0))).toBeVisible()

      await users.filter('bulk_029')
      await expect(users.row(bulkName(290))).toBeVisible()
      await expect(page.getByRole('row').filter({ hasText: 'bulk_' })).toHaveCount(10)

      // with a wider filter, the list loads the next pages while it scrolls to its end
      await users.filter('bulk_')
      await users.row(bulkName(1)).click()
      await expect(async () => {
        await users.table.hover()
        await page.mouse.wheel(0, 50_000)
        await expect(users.row(last)).toBeVisible({ timeout: 500 })
      }).toPass({ intervals: [0] })

      // a shift click selects past the rendered rows, and the selection survives filtering
      await users.row(last).click({ modifiers: ['Shift'] })
      await expect(page.getByText(`${COUNT - 1} Users Selected`)).toBeVisible()
      await users.filter('bulk_029')
      await users.expectSelected(bulkName(290))
      await expect(page.getByText(`${COUNT - 1} Users Selected`)).toBeVisible()

      // after a sort, a shift click range still starts at the clicked user
      await users.filter('bulk_000')
      await users.row(bulkName(2)).click()
      await users.sort('Username', 'ascending')
      await users.sort('Username', 'descending')
      await users.row(bulkName(4)).click({ modifiers: ['Shift'] })
      await expect(page.getByText('3 Users Selected')).toBeVisible()
    })

    test('deleting a user keeps the scroll position and the shift click anchor', async ({
      page,
    }) => {
      const users = new UsersSettingsPage(page)
      await users.goto({ filter: '' })
      await expect(users.row(bulkName(0))).toBeVisible()

      const target = bulkName(1500)
      // hovering a row in the loop would scroll it back into view
      await users.row(bulkName(0)).hover()
      const firstRow = page.getByRole('row').filter({ hasText: 'bulk_' }).first()
      while (!(await users.row(target).isVisible())) {
        const before = await firstRow.textContent()
        // less than the rendered rows, so the target is never skipped
        await page.mouse.wheel(0, 1_500)
        await expect(firstRow).not.toHaveText(before!)
      }

      // the table remembers this click as the start of a shift click range
      await users.row(bulkName(1499)).click()
      const reloaded = page.waitForResponse((response) =>
        /query UsersPage\b/.test(response.request().postData() ?? ''),
      )
      await users.openContextMenu(target)
      await users.deleteUserFromMenu(target)
      await reloaded

      await expect(users.row(target)).toBeHidden()
      await expect(users.row(bulkName(1499))).toBeVisible()
      await expect(users.row(bulkName(0))).toBeHidden()

      // a shift click range still starts at the user clicked before the list reloaded
      await users.row(bulkName(1502)).click({ modifiers: ['Shift'] })
      await users.expectSelected(bulkName(1499))
      await users.expectSelected(bulkName(1502))
      await expect(page.getByText('3 Users Selected')).toBeVisible()
    })
  })
})
