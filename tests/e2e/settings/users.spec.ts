import { expect, test } from '../fixtures'
import { signInAs, toast, uniqueName } from '@ynput/ayon-e2e'
import { apiAs } from '../support/api'
import { answerConfirm, expectConfirm, recordChanges } from '../support/confirm'
import { UsersSettingsPage } from '../pages/UsersSettingsPage'
import { LoginPage } from '../pages/LoginPage'
import { randomBytes } from 'crypto'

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

  test('the column widths and order are kept after a reload', async ({ page, createUser }) => {
    await createUser()
    const users = new UsersSettingsPage(page)
    await users.goto()
    const order = await users.columnNames()
    const width = await users.columnWidth('Email')

    await users.resizeColumn('Email', 80)
    await expect.poll(() => users.columnWidth('Email')).toBe(width + 80)
    await users.reorderColumn('Email', 'Username')
    await expect.poll(() => users.columnNames()).not.toEqual(order)
    const reordered = await users.columnNames()

    await page.reload()
    await expect.poll(() => users.columnNames()).toEqual(reordered)
    await expect.poll(() => users.columnWidth('Email')).toBe(width + 80)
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
    // Z to A by username; the first column shows the emails now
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
      // the real users plus mocked ones: creating this many would take minutes
      let bulk = Array.from({ length: COUNT }, (_, i) => ({
        node: {
          name: bulkName(i),
          active: true,
          accessGroups: '{}',
          defaultAccessGroups: [],
          allAttrib: JSON.stringify({ fullName: `Bulk ${i}`, email: `${bulkName(i)}@example.com` }),
        },
      }))
      await page.route('**/graphql', async (route) => {
        if (!/query UserList\s*\{/.test(route.request().postData() ?? '')) return route.continue()
        const response = await route.fetch()
        const json = await response.json()
        json.data.users.edges.push(...bulk)
        await route.fulfill({ response, json })
      })
      // deleting a mocked user only removes it from the mocked list
      await page.route('**/api/users/bulk_*', (route) => {
        if (route.request().method() !== 'DELETE') return route.continue()
        const name = new URL(route.request().url()).pathname.split('/').pop()
        bulk = bulk.filter((edge) => edge.node.name !== name)
        return route.fulfill({ status: 204 })
      })
    })

    test('filter, scroll and shift select', async ({ page }) => {
      const users = new UsersSettingsPage(page)
      await users.goto({ filter: '' })
      await expect(users.row(bulkName(0))).toBeVisible()
      const input = page.getByPlaceholder('Filter users')

      // every typed character is kept, and the list follows
      await input.click()
      await page.keyboard.type('bulk_029', { delay: 30 })
      await expect(input).toHaveValue('bulk_029')
      await expect(page).toHaveURL(/search-users=bulk_029/)
      await expect(users.row(bulkName(290))).toBeVisible()
      await expect(page.getByRole('row').filter({ hasText: 'bulk_' })).toHaveCount(10)

      // with a wider filter, the list scrolls to its end again (the server's own users can sort
      // after the mocked ones)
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
        /query UserList\s*\{/.test(response.request().postData() ?? ''),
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
