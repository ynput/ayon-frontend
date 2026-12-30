import { expect, test } from '../fixtures'
import { dialog, menuItem, runPrefix, toast, uniqueName } from '@ynput/ayon-e2e'
import { LoginPage } from '../pages/LoginPage'
import { ProjectsList } from '../pages/ProjectsList'
import { ProjectsManagerPage } from '../pages/ProjectsManagerPage'
import { TeamsPage } from '../pages/TeamsPage'
import { ViewsMenu } from '../pages/ViewsMenu'
import { answerConfirm, expectConfirm, recordChanges } from '../support/confirm'
import { requireAddon } from '../support/addons'

test.describe('projects manager', () => {
  test('create a new project from the dialog', async ({ page, api }) => {
    const name = uniqueName('newproj')
    const code = `e2e${Math.random().toString(36).slice(2, 8)}`
    // registered before the UI creates it, so it is removed even if the test fails half way
    test.info().attach('project', { body: name })
    try {
      const manager = new ProjectsManagerPage(page)
      await manager.goto()
      await manager.createProject({ label: name, code })

      const project = await api.getProject(name)
      expect(project.code).toBe(code)
      expect(project.active).toBe(true)
      // created with the default anatomy
      expect(project.folderTypes.length).toBeGreaterThan(0)
      expect(project.taskTypes.length).toBeGreaterThan(0)

      await manager.projects.search(name)
      await expect(manager.projectRow(name)).toBeVisible()
    } finally {
      await api.deleteProject(name)
    }
  })

  test('Enter in the edited project name creates the project with that name', async ({
    page,
    api,
  }) => {
    const first = { label: uniqueName('label'), name: uniqueName('custom') }
    const second = { label: uniqueName('label'), name: uniqueName('custom') }
    // registered before the UI creates them, so they are removed even if the test fails half way
    for (const { name } of [first, second]) test.info().attach('project', { body: name })
    try {
      const manager = new ProjectsManagerPage(page)
      await manager.goto()
      await page.getByRole('button', { name: 'add', exact: true }).first().click()
      const createDialog = dialog(page, 'Create a new project')
      await expect(createDialog).toBeVisible()
      // planning projects have no anatomy editor to wait for
      await createDialog
        .locator('label:text-is("Project state") + *')
        .getByRole('button')
        .first()
        .click()
      await page.locator('.options [data-value="planning"]').click()

      const typeName = async ({ label, name }: { label: string; name: string }) => {
        await createDialog.getByLabel('Project label').fill(label)
        await createDialog
          .getByPlaceholder('Project code')
          .fill(`e2e${Math.random().toString(36).slice(2, 8)}`)
        // the generated name turns into an input when clicked
        await createDialog.getByText(label, { exact: true }).click()
        const nameInput = createDialog.getByLabel('Project name')
        await nameInput.fill(name)
        return nameInput
      }

      // Shift+Enter creates it and keeps the dialog open for the next project
      await (await typeName(first)).press('Shift+Enter')
      await expect(toast(page, `Project ${first.label} created`)).toBeVisible({ timeout: 30_000 })
      await expect(createDialog.getByLabel('Project label')).toHaveValue('')

      await (await typeName(second)).press('Enter')
      await expect(toast(page, `Project ${second.label} created`)).toBeVisible({ timeout: 30_000 })
      await expect(createDialog).toBeHidden()
      // the manager selects the project it just created
      await expect(page).toHaveURL(new RegExp(`project=${second.name}`))

      for (const { label, name } of [first, second]) {
        await expect.poll(() => api.projectExists(name)).toBe(true)
        expect((await api.getProject(name)).label).toBe(label)
      }
    } finally {
      // nothing may query the projects while they are dropped
      await page.goto('about:blank')
      for (const { name } of [first, second]) {
        if (await api.projectExists(name)) await api.deleteProject(name)
      }
    }
  })

  test('archive and then delete a project', async ({ page, api, projectName }) => {
    const manager = new ProjectsManagerPage(page)
    await manager.goto()

    await manager.archiveProject(projectName)
    await expect.poll(async () => (await api.getProject(projectName)).active).toBe(false)

    // archived projects drop out of the list until "Show archived" is on
    await expect(manager.projectRow(projectName)).toBeHidden()
    await manager.showArchived()
    await expect(manager.projectRow(projectName)).toBeVisible()

    const changes = recordChanges(page, /^DELETE /)
    await manager.askDeleteProject(projectName)
    await expectConfirm(page, {
      header: `Delete Project: ${projectName}`,
      message: 'This cannot be undone',
      cancel: 'Cancel',
      confirm: 'Delete',
    })
    await answerConfirm(page, 'Cancel')
    await expect(manager.projectRow(projectName)).toBeVisible()
    expect(await api.projectExists(projectName)).toBe(true)
    expect(changes).toEqual([])

    await manager.deleteProject(projectName)
    expect(changes).toEqual([`DELETE /api/projects/${projectName}`])
    await expect.poll(() => api.projectExists(projectName)).toBe(false)
    await expect(manager.projectRow(projectName)).toBeHidden()
  })

  test('activate an archived project', async ({ page, api, projectName }) => {
    await api.patch(`/api/projects/${projectName}`, { active: false })
    const manager = new ProjectsManagerPage(page)
    await manager.goto()
    await manager.showArchived()

    await manager.activateProject(projectName)

    await expect.poll(async () => (await api.getProject(projectName)).active).toBe(true)
    // toggle "Show archived" off again: active projects are listed without it
    await manager.showArchived()
    await manager.projects.search(projectName)
    await expect(manager.projectRow(projectName)).toBeVisible()
  })

  test('archived projects are at the end of the list of Project access, in grey', async ({
    page,
    api,
    projectName,
  }) => {
    const active = await api.createProject({ name: `${projectName}_b` })
    try {
      await api.patch(`/api/projects/${projectName}`, { active: false })
      // the list renders the rows in view, so the page gets only this test's projects
      await page.route(
        (url) => url.pathname === '/api/projects',
        async (route) => {
          const response = await route.fetch()
          const json = await response.json()
          json.projects = json.projects.filter((p: any) => p.name.startsWith(projectName))
          await route.fulfill({ response, json })
        },
      )
      const manager = new ProjectsManagerPage(page)
      await manager.goto('projectAccess', active)
      const row = page.getByRole('row').filter({ hasText: projectName })
      const names = row.locator('.value')
      await expect(names).toHaveText([active])

      await manager.showArchived()

      await expect(names).toHaveText([active, projectName])
      // FLAG: an archived project is only told apart by its colour, so it is checked by its class
      await expect(row.locator('.inactive .value')).toHaveText([projectName])
    } finally {
      // nothing may query the project while it is dropped
      await page.goto('about:blank')
      await api.deleteProject(active)
    }
  })

  test('create a folder from the menu of a project that is not selected', async ({
    page,
    api,
    projectName,
  }) => {
    await requireAddon(api, 'powerpack', { license: true })
    // the shared prefix lets one search show both projects
    const other = await api.createProject({ name: `${projectName}_f` })
    const label = uniqueName('folder')
    const projectFolderOf = async (name: string) =>
      (await api.get('/api/projects')).projects.find((p: any) => p.name === name)?.projectFolder
    try {
      // the manager selects the project it opens
      await page.goto(`/manageProjects/anatomy?project=${projectName}`)
      const list = new ProjectsList(page)
      await list.search(projectName)
      await list.expectSelection([projectName], [other])

      // the menu is built when it opens, and only offers folders once the powerpack license check is done
      await expect(async () => {
        await list.row(other, { exact: true }).click({ button: 'right' })
        await expect(menuItem(page, 'Move project')).toBeVisible({ timeout: 1_000 })
      }).toPass()

      await list.expectSelection([projectName], [other])
      await expect(page).toHaveURL(new RegExp(`[?&]project=${projectName}(&|$)`))

      await menuItem(page, 'Create folder').click()
      const folderDialog = dialog(page, /^Create folder/i)
      await folderDialog.getByPlaceholder('Enter folder label').fill(label)
      await folderDialog.getByRole('button', { name: /Create folder$/ }).click()
      await expect(folderDialog).toBeHidden()

      await expect.poll(() => projectFolderOf(other)).toBeTruthy()
      const { folders } = await api.get('/api/projectFolders')
      expect(await projectFolderOf(other)).toBe(folders.find((f: any) => f.label === label)?.id)
      expect(await projectFolderOf(projectName)).toBeFalsy()
      await list.expectSelection([projectName], [other])
    } finally {
      await api.deleteProject(other)
      const { folders } = await api.get('/api/projectFolders')
      for (const folder of folders.filter((f: any) => f.label === label)) {
        await api.delete(`/api/projectFolders/${folder.id}`)
      }
    }
  })

  test('an open project folder stays open on the other tabs and after a reload', async ({
    page,
    api,
    projectName,
  }) => {
    await requireAddon(api, 'powerpack', { license: true })
    const label = uniqueName('folder')
    const { id: folderId } = await api.post('/api/projectFolders', { label })
    try {
      await api.post('/api/projectFolders/assign', { folderId, projectNames: [projectName] })
      const manager = new ProjectsManagerPage(page)
      await manager.goto()
      const folder = manager.projects.row(label)
      const project = manager.projects.row(projectName, { exact: true })
      await expect(folder).toBeVisible()
      await expect(project).toBeHidden()
      await folder.locator('.expander').click()
      await expect(project).toBeVisible()

      for (const [name, url] of [
        ['Teams', /teams/],
        ['Project access', /projectAccess/],
      ] as const) {
        await page.getByRole('link', { name, exact: true }).click()
        await expect(page).toHaveURL(url)
        await expect(folder).toBeVisible()
        await expect(project).toBeVisible()
      }
      await page.reload()
      // the folders show once the license check is done, before it all projects do
      await expect(folder).toBeVisible()
      await expect(project).toBeVisible()

      await folder.locator('.expander').click()
      await expect(project).toBeHidden()
      await page.getByRole('link', { name: 'Teams', exact: true }).click()
      await expect(page).toHaveURL(/teams/)
      await expect(folder).toBeVisible()
      await expect(project).toBeHidden()
    } finally {
      await api.delete(`/api/projectFolders/${folderId}`)
    }
  })

  test('the projects list keeps its width on every frame when the tab changes', async ({
    page,
    // without a project, Project access has no panels
    projectName,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem('projects-list-splitter', JSON.stringify([25, 75]))
      // the places of all panel borders, on every frame
      const seen: string[][] = []
      Object.assign(window, { seenBorders: seen })
      const watch = () => {
        const borders = [...document.querySelectorAll('.splitter-gutter')].map((gutter) =>
          Math.round(gutter.getBoundingClientRect().x).toString(),
        )
        if (borders.length) seen.push(borders)
        requestAnimationFrame(watch)
      }
      requestAnimationFrame(watch)
    })
    const takeBorders = () =>
      page.evaluate(() => (window as unknown as { seenBorders: string[][] }).seenBorders.splice(0))
    const manager = new ProjectsManagerPage(page)
    await manager.goto('anatomy', projectName)
    await expect(page.locator('.splitter-gutter')).toHaveCount(1)
    const [width] = (await takeBorders()).at(-1)!

    for (const [name, header] of [
      ['Project permissions', 'Access groups'],
      ['Project access', 'All users'],
      ['Teams', 'Users'],
    ]) {
      await page.getByRole('link', { name, exact: true }).click()
      await expect(
        page.locator('.table-list-header-title').getByText(header, { exact: true }),
      ).toBeVisible()
      await takeBorders()
      // long enough to see panels that keep resizing each other
      await page.waitForTimeout(500)
      const still = await takeBorders()
      expect(new Set(still.map(String)).size, `the panels of ${name} move`).toBe(1)
    }
    // and while the pages change
    for (const name of ['Project permissions', 'Teams', 'Anatomy']) {
      await page.getByRole('link', { name, exact: true }).click()
      await page.waitForTimeout(700)
      const widths = new Set((await takeBorders()).map(([first]) => first))
      expect([...widths], `the projects list jumps on the way to ${name}`).toEqual([width])
    }
  })

  test('deleting a project folder asks first and keeps its projects', async ({
    page,
    api,
    projectName,
  }) => {
    await requireAddon(api, 'powerpack', { license: true })
    const label = uniqueName('folder')
    const { id: folderId } = await api.post('/api/projectFolders', { label })
    const folderExists = async () =>
      (await api.get('/api/projectFolders')).folders.some((f: any) => f.id === folderId)
    try {
      await api.post('/api/projectFolders/assign', { folderId, projectNames: [projectName] })
      const manager = new ProjectsManagerPage(page)
      await manager.goto()
      const folder = manager.projects.row(label)
      await expect(folder).toBeVisible()
      const changes = recordChanges(page, /^DELETE /)

      const askDelete = async () => {
        // the menu only offers folders once the powerpack license check is done
        await expect(async () => {
          await folder.click({ button: 'right' })
          await expect(menuItem(page, 'Delete (only folder)')).toBeVisible({ timeout: 1_000 })
        }).toPass()
        await menuItem(page, 'Delete (only folder)').click()
        await expectConfirm(page, {
          header: `Delete ${label}`,
          message: 'Only the folder(s) will be deleted. Projects inside the folder will remain.',
          cancel: 'Cancel',
          confirm: 'Delete',
        })
      }
      await askDelete()
      await answerConfirm(page, 'close')
      await expect(folder).toBeVisible()
      expect(await folderExists()).toBe(true)
      expect(changes).toEqual([])

      await askDelete()
      await answerConfirm(page, 'Delete')

      await expect(folder).toBeHidden()
      await manager.projects.search(projectName)
      await expect(manager.projectRow(projectName)).toBeVisible()
      await expect.poll(folderExists).toBe(false)
      expect(changes).toEqual([`DELETE /api/projectFolders/${folderId}`])
      expect(await api.projectExists(projectName)).toBe(true)
    } finally {
      if (await folderExists()) await api.delete(`/api/projectFolders/${folderId}`)
    }
  })

  test('rename the label of a project', async ({ page, api, projectName }) => {
    const label = `E2E Renamed ${Math.random().toString(36).slice(2, 8)}`
    const manager = new ProjectsManagerPage(page)
    await manager.goto()

    await manager.renameProject(projectName, label)

    await expect.poll(async () => (await api.getProject(projectName)).label).toBe(label)
    await expect(manager.projectRow(label)).toBeVisible()
    expect(await api.projectExists(projectName)).toBe(true)
  })

  test('change a project attribute in the project anatomy', async ({ page, api, projectName }) => {
    expect((await api.getProject(projectName)).attrib.fps).not.toBe(48)
    const manager = new ProjectsManagerPage(page)
    await manager.goto('anatomy', projectName)
    await manager.anatomy.expand('Attributes')

    const fps = manager.anatomy.field('root_attributes_fps').getByRole('spinbutton')
    await fps.fill('48')
    await fps.blur()
    await manager.saveAnatomy()

    await expect.poll(async () => (await api.getProject(projectName)).attrib.fps).toBe(48)
    await manager.goto('anatomy', projectName)
    await manager.anatomy.expand('Attributes')
    await expect(fps).toHaveValue('48')
  })

  // FLAG (app bug): Select/Checkbox widgets report their null defaults on mount, which enables "Save changes"
  // fixed in ynput/ayon-frontend#2398, switch back to test() once it is merged
  test.fixme(
    'viewing the project anatomy does not mark it as changed',
    async ({ page, projectName }) => {
      const manager = new ProjectsManagerPage(page)
      await manager.goto('anatomy', projectName)
      const save = page.getByRole('button', { name: 'Save changes' })
      await expect(save).toBeDisabled()

      await manager.anatomy.expand('Attributes')

      await expect(
        manager.anatomy.field('root_attributes_fps').getByRole('spinbutton'),
      ).toBeVisible()
      await expect(save).toBeDisabled()
    },
  )

  test('give a user access to a project with an access group', async ({
    page,
    api,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const user = await createUser()
    const manager = new ProjectsManagerPage(page)
    await manager.gotoProjectAccess(projectName)

    await manager.addProjectAccess(user.name, accessGroup)

    await expect(manager.accessUserRow(user.name)).toContainText(accessGroup)
    await expect
      .poll(async () => (await api.getUser(user.name)).data.accessGroups?.[projectName])
      .toEqual([accessGroup])
  })

  test('give access to a user that is not selected from its context menu', async ({
    page,
    api,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const selected = await createUser()
    const target = await createUser()
    const manager = new ProjectsManagerPage(page)
    await manager.gotoProjectAccess(projectName)
    await manager.selectAccessUser(selected.name)

    await manager.openAccessUserMenu(target.name)

    await manager.expectAccessUserSelected(selected.name)
    await manager.expectAccessUserSelected(target.name, false)

    await manager.addProjectAccessFromMenu(target.name, accessGroup)

    await expect(manager.accessUserRow(target.name)).toContainText(accessGroup)
    await expect(manager.accessUserRow(selected.name)).not.toContainText(accessGroup)
    await expect
      .poll(async () => (await api.getUser(target.name)).data.accessGroups?.[projectName])
      .toEqual([accessGroup])
    expect((await api.getUser(selected.name)).data.accessGroups?.[projectName]).toBeUndefined()
  })

  test('add access with the A key, remove it with the R key and the context menu', async ({
    page,
    api,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const target = await createUser()
    const member = await createUser({ accessGroups: { [projectName]: [accessGroup] } })
    const accessOf = async (user: string) =>
      (await api.getUser(user)).data.accessGroups?.[projectName] ?? []
    const manager = new ProjectsManagerPage(page)
    await manager.gotoProjectAccess(projectName)
    const targetInGroup = manager.accessGroupUserRow(accessGroup, target.name)
    const memberInGroup = manager.accessGroupUserRow(accessGroup, member.name)
    await expect(memberInGroup).toBeVisible()
    await expect(targetInGroup).toBeHidden()

    await manager.selectAccessUser(target.name)
    await page.keyboard.press('a')
    await manager.pickAccessGroup(target.name, accessGroup)
    await expect(targetInGroup).toBeVisible()
    await expect.poll(() => accessOf(target.name)).toEqual([accessGroup])

    await manager.selectAccessGroupUser(accessGroup, target.name)
    await page.keyboard.press('r')
    await expect(targetInGroup).toBeHidden()
    await expect.poll(() => accessOf(target.name)).toEqual([])
    await expect(memberInGroup).toBeVisible()
    expect(await accessOf(member.name)).toEqual([accessGroup])

    await memberInGroup.click({ button: 'right' })
    await menuItem(page, 'Remove access').click()
    await expect(memberInGroup).toBeHidden()
    await expect.poll(() => accessOf(member.name)).toEqual([])
  })

  test('two selected projects show the users of both', async ({
    page,
    api,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const other = await api.createProject({ name: `${projectName}_b` })
    try {
      const user = await createUser({ accessGroups: { [projectName]: [accessGroup] } })
      const otherUser = await createUser({ accessGroups: { [other]: [accessGroup] } })
      // the list renders the rows in view, so the page gets only this test's projects
      await page.route(
        (url) => url.pathname === '/api/projects',
        async (route) => {
          const response = await route.fetch()
          const json = await response.json()
          json.projects = json.projects.filter((p: any) => p.name.startsWith(projectName))
          await route.fulfill({ response, json })
        },
      )
      const manager = new ProjectsManagerPage(page)
      await manager.gotoProjectAccess(projectName)
      await expect(manager.accessGroupUserRow(accessGroup, user.name)).toBeVisible()
      await expect(manager.accessGroupUserRow(accessGroup, otherUser.name)).toBeHidden()

      await manager.projects.row(other, { exact: true }).click({ modifiers: ['ControlOrMeta'] })

      await expect(manager.accessGroupUserRow(accessGroup, user.name)).toBeVisible()
      await expect(manager.accessGroupUserRow(accessGroup, otherUser.name)).toBeVisible()
    } finally {
      // nothing may query the project while it is dropped
      await page.goto('about:blank')
      await api.deleteProject(other)
    }
  })
})

// the view of the page is per user, so these filters are the ones of a user of their own
test.describe('project access filters', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('each table has its own search and filter, and the view keeps the filters', async ({
    page,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const manager = await createUser({ isManager: true })
    const accessGroups = { [projectName]: [accessGroup] }
    const fullName = `Nora ${uniqueName('Quill')}`
    const nora = await createUser({ fullName, accessGroups })
    const member = await createUser({ accessGroups })
    const other = await createUser()

    const login = new LoginPage(page)
    await login.goto()
    await login.login(manager.name, manager.password)
    await expect(login.userMenuButton).toBeVisible()
    const access = new ProjectsManagerPage(page)
    await access.gotoProjectAccess(projectName, { savedView: true })
    const noraInGroup = access.accessGroupUserRow(accessGroup, fullName)
    const memberInGroup = access.accessGroupUserRow(accessGroup, member.name)

    // a search is only for its own table
    await access.searchAccess('All users', other.name)
    await expect(access.accessUserRow(member.name)).toBeHidden()
    await expect(memberInGroup).toBeVisible()
    await access.searchAccess('Access groups', nora.name)
    await expect(noraInGroup).toBeVisible()
    await expect(memberInGroup).toBeHidden()
    await access.searchAccess('Access groups', '')
    await expect(memberInGroup).toBeVisible()

    // collapses every group, then expands them again
    await page.locator('button[data-tooltip="Collapse all"]').click()
    await expect(memberInGroup).not.toBeInViewport()
    await page.locator('button[data-tooltip="Expand all"]').click()
    await expect(memberInGroup).toBeInViewport()

    // the user name finds the user too, the value is the full name
    await access.searchAccess('All users', '')
    const usersFilter = await access.openAccessFilter('All users')
    await usersFilter.add('User')
    await usersFilter.root.locator('input:focus').fill(nora.name)
    await usersFilter.root.getByRole('listitem').filter({ hasText: fullName }).click()
    await usersFilter.close()
    await expect(usersFilter.chip('User')).toContainText(fullName)
    await expect(access.accessUserRow(fullName)).toBeVisible()
    await expect(access.accessUserRow(member.name)).toBeHidden()
    await expect(memberInGroup).toBeVisible()

    // from the menu of a row, for the table of the row
    await memberInGroup.click({ button: 'right' })
    // a reload before the view is saved would cancel the save
    const viewSaved = page.waitForResponse(
      (response) =>
        response.url().includes('/api/views/projectAccess') &&
        response.request().method() !== 'GET' &&
        !!response.request().postData()?.includes(member.name) &&
        response.ok(),
    )
    await menuItem(page, 'Filter by user').click()
    await expect(noraInGroup).toBeHidden()
    await expect(memberInGroup).toBeVisible()
    await expect(access.accessUserRow(fullName)).toBeVisible()
    await viewSaved

    await page.reload()
    await expect(access.accessFilter('All users').chip('User')).toContainText(fullName)
    await expect(access.accessUserRow(fullName)).toBeVisible()
    await expect(access.accessUserRow(member.name)).toBeHidden()
    await expect(memberInGroup).toBeVisible()
    await expect(noraInGroup).toBeHidden()

    // the views menu resets the view, and the filters with it
    const views = new ViewsMenu(page)
    await views.open()
    await views.resetWorkingView()
    await page.keyboard.press('Escape')
    await expect(access.accessFilter('All users').root).toBeHidden()
    await expect(noraInGroup).toBeVisible()
  })

  test('the users are filtered by team, access group and attribute', async ({
    page,
    api,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const manager = await createUser({ isManager: true })
    const accessGroups = { [projectName]: [accessGroup] }
    const email = `${uniqueName('mail')}@e2e.test`
    const teamMember = await createUser({ email, developerMode: true })
    const groupMember = await createUser({ accessGroups })
    const team = uniqueName('team')
    await api.createTeam(projectName, team, [{ name: teamMember.name }])

    const login = new LoginPage(page)
    await login.goto()
    await login.login(manager.name, manager.password)
    await expect(login.userMenuButton).toBeVisible()
    const access = new ProjectsManagerPage(page)
    await access.gotoProjectAccess(projectName, { savedView: true })

    // FLAG: the first change creates the user's view and loads it again, which drops a change made
    // while it loads
    const viewLoaded = page.waitForResponse(
      (response) => response.url().includes('/api/views/projectAccess/working') && response.ok(),
    )
    // the email finds the user, in the search and in the filter
    await access.searchAccess('All users', email)
    await expect(access.accessUserRow(teamMember.name)).toBeVisible()
    await expect(access.accessUserRow(groupMember.name)).toBeHidden()
    await access.searchAccess('All users', runPrefix())

    for (const [field, value, shown, hidden, typed = value] of [
      ['Team', team, teamMember.name, groupMember.name],
      ['Access group', accessGroup, groupMember.name, teamMember.name],
      ['User', teamMember.name, teamMember.name, groupMember.name, email],
      ['Developer mode', 'Yes', teamMember.name, groupMember.name],
    ]) {
      await expect(access.accessUserRow(hidden)).toBeVisible()
      const filter = await access.openAccessFilter('All users')
      await filter.pick(field)
      await filter.root.locator('input:focus').fill(typed)
      await filter.pick(value)
      await filter.close()
      await expect(access.accessUserRow(shown)).toBeVisible()
      await expect(access.accessUserRow(hidden)).toBeHidden()
      await viewLoaded
      await filter.remove(field)
    }
  })

  test('the team filter knows a user who was just added on the Teams tab', async ({
    page,
    api,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const manager = await createUser({ isManager: true })
    // the Teams tab lists the users with access to the project
    const user = await createUser({ accessGroups: { [projectName]: [accessGroup] } })
    const other = await createUser()
    const team = uniqueName('team')
    await api.createTeam(projectName, team, [{ name: other.name }])

    const login = new LoginPage(page)
    await login.goto()
    await login.login(manager.name, manager.password)
    await expect(login.userMenuButton).toBeVisible()
    const access = new ProjectsManagerPage(page)
    await access.gotoProjectAccess(projectName, { savedView: true })

    // without a reload, so the page still has the teams it loaded
    await page.getByRole('link', { name: 'Teams' }).click()
    const teams = new TeamsPage(page)
    await teams.selectTeam(team)
    await teams.searchUsers(user.name)
    await teams.addUserToSelectedTeam(user.name, team)
    await expect
      .poll(async () => (await api.getTeamMembers(projectName, team))?.map(({ name }) => name))
      .toContain(user.name)
    await page.getByRole('link', { name: 'Project access' }).click()

    const filter = await access.openAccessFilter('All users')
    await filter.add('Team', team)
    await filter.close()
    await expect(access.accessUserRow(user.name)).toBeVisible()
    await expect(access.accessUserRow(other.name)).toBeVisible()
    await expect(access.accessUserRow(manager.name)).toBeHidden()
  })
})
