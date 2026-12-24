import { assigned, hierarchy, onlyFolders } from '../permissions/restrictedUser'
import { answerConfirm, expect, expectConfirm, recordChanges, test } from '../support/confirm'
import { AccessGroupsPage } from '../pages/AccessGroupsPage'
import { confirmDialog, dialog, menuItem, toast, uniqueName } from '@ynput/ayon-e2e'

test.describe('access groups', () => {
  test('create an access group', async ({ page, api }) => {
    const name = uniqueName('ag')
    try {
      const groups = new AccessGroupsPage(page)
      await groups.goto()
      await groups.newButton.click()
      const newGroup = dialog(page, 'New access group')
      await expect(newGroup).toBeVisible()
      // FLAG: the "Access group name" label is not associated with its input; it is the autofocused field
      await newGroup.locator('input:focus').fill(name)
      await newGroup.getByRole('button', { name: 'Create access group' }).click()

      await expect(newGroup).toBeHidden()
      await expect(page.getByRole('row', { name: name })).toBeVisible()
      await expect.poll(() => api.listAccessGroupNames()).toContain(name)
    } finally {
      await api.deleteAccessGroup(name)
    }
  })

  test('search the access groups', async ({ page, api, accessGroup }) => {
    const name = uniqueName('find')
    await api.createAccessGroup(name)
    try {
      const groups = new AccessGroupsPage(page)
      await groups.goto()
      await groups.select(accessGroup)

      await groups.search(name.toUpperCase())
      await expect(groups.row(name)).toBeVisible()
      await expect(groups.row(accessGroup)).toBeHidden()

      await groups.search('')
      await expect(groups.row(accessGroup)).toBeVisible()
      await groups.expectSelected(accessGroup)
    } finally {
      await api.deleteAccessGroup(name)
    }
  })

  test('delete an access group that is not selected', async ({ page, api, accessGroup }) => {
    const name = uniqueName('ag')
    await api.createAccessGroup(name)
    try {
      const groups = new AccessGroupsPage(page)
      await groups.goto()
      await groups.select(accessGroup)

      await groups.row(name).click({ button: 'right' })

      await expect(menuItem(page, 'Delete')).toBeVisible()
      await groups.expectSelected(accessGroup)
      await groups.expectSelected(name, false)

      const changes = recordChanges(page, /^DELETE /)
      await menuItem(page, 'Delete').click()
      await expectConfirm(page, {
        header: 'Delete Access group',
        message: 'Are you sure you want to delete this access group ?',
        cancel: 'Cancel',
        confirm: 'Delete',
      })
      await answerConfirm(page, 'Cancel')
      await expect(groups.row(name)).toBeVisible()
      await groups.expectSelected(accessGroup)
      expect(await api.listAccessGroupNames()).toContain(name)
      expect(changes).toEqual([])

      await groups.row(name).click({ button: 'right' })
      await menuItem(page, 'Delete').click()
      await answerConfirm(page, 'Delete')

      await expect(groups.row(name)).toBeHidden()
      await groups.expectSelected(accessGroup)
      expect(changes).toEqual([`DELETE /api/accessGroups/${name}/_`])
      await expect.poll(() => api.listAccessGroupNames()).not.toContain(name)
      expect(await api.listAccessGroupNames()).toContain(accessGroup)
    } finally {
      await api.deleteAccessGroup(name)
    }
  })

  test('delete in the menu of the list asks first and deletes the selected access group', async ({
    page,
    accessGroup,
    server,
  }) => {
    // `server` answers the delete, the page's list leaves the group out after it
    let deleted = false
    await server.changeAnswer('/api/accessGroups/_', (groups) =>
      groups.filter((g: any) => !deleted || g.name !== accessGroup),
    )
    server.on('DELETE', '/api/accessGroups/*/_', { apply: () => (deleted = true) })
    const groups = new AccessGroupsPage(page)
    await groups.goto()
    await groups.select(accessGroup)

    await (await groups.openDelete()).click()
    await expectConfirm(page, {
      header: 'Delete Access group',
      message: 'Are you sure you want to delete this access group ?',
      cancel: 'Cancel',
      confirm: 'Delete',
    })
    await answerConfirm(page, 'close')
    await groups.expectSelected(accessGroup)
    expect(server.changes).toEqual([])

    // the server refuses: the group stays and the user is told
    server.on('DELETE', '/api/accessGroups/*/_', { status: 403, json: { detail: 'Group in use' } })
    await (await groups.openDelete()).click()
    await answerConfirm(page, 'Delete')
    await expect(toast(page, 'Error deleting Access group')).toBeVisible()
    await groups.expectSelected(accessGroup)

    server.on('DELETE', '/api/accessGroups/*/_', { apply: () => (deleted = true) })
    await (await groups.openDelete()).click()
    await answerConfirm(page, 'Delete')
    await expect(toast(page, 'Access group deleted')).toBeVisible()
    await expect(groups.row(accessGroup)).toBeHidden()
    expect(server.changes).toEqual(Array(2).fill(`DELETE /api/accessGroups/${accessGroup}/_`))
  })

  test('clearing the project overrides of an access group asks first', async ({
    page,
    api,
    accessGroup,
    projectName,
  }) => {
    const other = uniqueName('ag')
    await api.createAccessGroup(other)
    const isOverridden = async (name: string) =>
      (await api.get(`/api/accessGroups/${projectName}`)).find((g: any) => g.name === name)
        ?.isProjectLevel
    try {
      for (const name of [accessGroup, other])
        await api.put(`/api/accessGroups/${name}/${projectName}`, { create: { enabled: true } })
      expect(await isOverridden(accessGroup)).toBe(true)
      const groups = new AccessGroupsPage(page)
      await groups.gotoProject(projectName)
      await groups.row(accessGroup).click()
      await groups.expectSelected(accessGroup)
      await groups.expectProjectMark(accessGroup)
      await groups.expectProjectMark(other)
      const changes = recordChanges(page, /^DELETE /)
      const clear = page.getByRole('button', { name: 'Clear project overrides' })
      const question = {
        header: 'Clear project overrides',
        message:
          'Are you sure you want to delete all project override settings for this access group?',
        cancel: 'Cancel',
        confirm: 'Clear',
      }

      // the button clears the selected group
      await clear.click()
      await expectConfirm(page, question)
      await answerConfirm(page, 'close')
      await expect(clear).toBeEnabled()
      expect(await isOverridden(accessGroup)).toBe(true)
      expect(changes).toEqual([])

      await clear.click()
      await answerConfirm(page, 'Clear')
      await expect(clear).toBeDisabled()
      await groups.expectProjectMark(accessGroup, false)
      await groups.expectProjectMark(other)
      expect(await isOverridden(accessGroup)).toBe(false)
      expect(await isOverridden(other)).toBe(true)

      // the menu clears the right-clicked one
      await groups.row(other).click({ button: 'right' })
      await menuItem(page, 'Clear overrides').click()
      await expectConfirm(page, question)
      await answerConfirm(page, 'Escape')
      expect(await isOverridden(other)).toBe(true)

      await groups.row(other).click({ button: 'right' })
      await menuItem(page, 'Clear overrides').click()
      await answerConfirm(page, 'Clear')
      await expect.poll(() => isOverridden(other)).toBe(false)
      expect(changes).toEqual(
        [accessGroup, other].map((name) => `DELETE /api/accessGroups/${name}/${projectName}`),
      )
      // only the project's settings are gone, not the groups
      expect(await api.listAccessGroupNames()).toEqual(expect.arrayContaining([accessGroup, other]))
    } finally {
      await api.deleteAccessGroup(other)
    }
  })

  test('restrict folder creation for an access group', async ({ page, api, accessGroup }) => {
    const groups = new AccessGroupsPage(page)
    await groups.goto()
    await groups.select(accessGroup)

    await groups.setRestriction('Restrict folder creation', true)
    await groups.save()

    await expect.poll(async () => (await api.getAccessGroup(accessGroup)).create.enabled).toBe(true)
    const permissions = await api.getAccessGroup(accessGroup)
    expect(permissions.read.enabled).toBe(false)
    expect(permissions.update.enabled).toBe(false)

    await groups.goto()
    await groups.select(accessGroup)
    await expect(groups.restrictionCheckbox('Restrict folder creation')).toBeChecked()
  })

  test('an assigned folder entry does not show the path of the previously selected group', async ({
    page,
    api,
    accessGroup,
  }) => {
    const other = uniqueName('ag')
    // one entry in each group: the editor reuses the entry's inputs when the entry counts match
    await api.createAccessGroup(accessGroup, { read: onlyFolders(assigned()) })
    await api.createAccessGroup(other, { read: onlyFolders(hierarchy('/gs_animation')) })
    try {
      const groups = new AccessGroupsPage(page)
      const path = groups.editor.textbox('root_read_access_list_0_path')
      await groups.goto()
      await groups.select(other)
      await groups.editor.expand('Restrict folder read')
      await expect(path).toHaveValue('/gs_animation')

      await groups.select(accessGroup)
      await groups.editor.expand('Restrict folder read')
      await expect(path).toHaveValue('')
    } finally {
      await api.deleteAccessGroup(other)
    }
  })

  test("clear a project's own settings of an access group", async ({
    page,
    api,
    projectName,
    accessGroup,
  }) => {
    const permissions = await api.getAccessGroup(accessGroup)
    await api.put(`/api/accessGroups/${accessGroup}/${projectName}`, {
      ...permissions,
      create: { enabled: true, access_list: [] },
    })
    const groups = new AccessGroupsPage(page)
    await groups.gotoProject(projectName)
    await groups.select(accessGroup, 'Restrict folder creation')
    await expect(groups.restrictionCheckbox('Restrict folder creation')).toBeChecked()

    await groups.row(accessGroup).click({ button: 'right' })
    await menuItem(page, 'Clear overrides').click()
    await confirmDialog(page).getByRole('button', { name: 'Clear' }).click()

    await expect
      .poll(async () => (await api.get(`/api/accessGroups/${projectName}`)) as { name: string }[])
      .toContainEqual(expect.objectContaining({ name: accessGroup, isProjectLevel: false }))
    await expect(groups.restrictionCheckbox('Restrict folder creation')).not.toBeChecked()
    // the studio's group is still there
    expect(await api.listAccessGroupNames()).toContain(accessGroup)
  })
})
