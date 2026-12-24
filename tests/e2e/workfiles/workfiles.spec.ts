import { confirmDialog, menuItem, toast, uniqueName } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { WorkfilesPage } from '../pages/WorkfilesPage'
import { apiAs } from '../support/api'
import { answerConfirm, expectConfirm, recordChanges } from '../support/confirm'

test.describe('workfiles', () => {
  test('delete a workfile of a task', async ({ page, api, projectName }) => {
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const task = await api.createTask(projectName, {
      folderId: folder.id,
      name: 'lighting',
      taskType: 'Lighting',
    })
    const keep = await api.createWorkfile(projectName, {
      taskId: task.id,
      path: '{root[work]}/sh010/lighting/scene_v001.ma',
    })
    const old = await api.createWorkfile(projectName, {
      taskId: task.id,
      path: '{root[work]}/sh010/lighting/scene_v002.ma',
    })

    const workfiles = new WorkfilesPage(page)
    await workfiles.goto(projectName)
    await workfiles.openTask('sh010', 'lighting')
    await expect(workfiles.row('scene_v001.ma')).toBeVisible()
    await expect(workfiles.row('scene_v002.ma')).toBeVisible()

    const changes = recordChanges(page, /\/workfiles\//)
    await workfiles.askDeleteWorkfile('scene_v002.ma')
    await expectConfirm(page, {
      header: 'Delete scene_v002.ma',
      cancel: 'Cancel',
      confirm: 'Delete',
    })
    await answerConfirm(page, 'Escape')
    await expect(workfiles.row('scene_v002.ma')).toBeVisible()
    expect(await api.workfileExists(projectName, old)).toBe(true)
    expect(changes).toEqual([])

    // a refused delete keeps the file and says so
    const workfile = `**/api/projects/${projectName}/workfiles/${old}`
    await page.route(workfile, (route) =>
      route.request().method() === 'DELETE'
        ? route.fulfill({ status: 500, json: { detail: 'No' } })
        : route.fallback(),
    )
    await workfiles.askDeleteWorkfile('scene_v002.ma')
    await answerConfirm(page, 'Delete')
    await expect(toast(page, 'Error deleting workfile')).toBeVisible()
    await expect(workfiles.row('scene_v002.ma')).toBeVisible()
    await page.unroute(workfile)

    await workfiles.deleteWorkfile('scene_v002.ma')

    await expect(workfiles.row('scene_v002.ma')).toBeHidden()
    await expect(workfiles.row('scene_v001.ma')).toBeVisible()
    await expect.poll(() => api.workfileExists(projectName, old)).toBe(false)
    expect(await api.workfileExists(projectName, keep)).toBe(true)
  })

  test('picking a second folder keeps the task selected in both', async ({
    page,
    api,
    projectName,
  }) => {
    for (const name of ['sh010', 'sh020']) {
      const folder = await api.createFolder(projectName, { name, folderType: 'Shot' })
      const task = await api.createTask(projectName, {
        folderId: folder.id,
        name: 'lighting',
        taskType: 'Lighting',
      })
      await api.createWorkfile(projectName, {
        taskId: task.id,
        path: `{root[work]}/${name}/lighting/${name}_v001.ma`,
      })
    }

    const workfiles = new WorkfilesPage(page)
    await workfiles.goto(projectName)
    await workfiles.openTask('sh010', 'lighting')
    await expect(workfiles.row('sh010_v001.ma')).toBeVisible()
    await expect(workfiles.row('sh020_v001.ma')).toBeHidden()

    await workfiles.slicer.row('sh020').click({ modifiers: ['ControlOrMeta'] })

    // the two tasks are a group, each with its folder
    await expect(workfiles.row('lighting').filter({ hasText: 'sh010' })).toBeVisible()
    await expect(workfiles.row('lighting').filter({ hasText: 'sh020' })).toBeVisible()
    await expect(workfiles.row('sh010_v001.ma')).toBeVisible()
    await expect(workfiles.row('sh020_v001.ma')).toBeVisible()
  })

  test('a failed task request keeps the page usable', async ({ page, api, projectName }) => {
    for (const name of ['sh010', 'sh020']) {
      const folder = await api.createFolder(projectName, { name, folderType: 'Shot' })
      await api.createTask(projectName, {
        folderId: folder.id,
        name: 'lighting',
        taskType: 'Lighting',
      })
    }

    const workfiles = new WorkfilesPage(page)
    await workfiles.goto(projectName)
    await workfiles.openTask('sh010', 'lighting')

    // the tasks of several folders fail to load, as with an expired session or a restarting server
    await page.route('**/graphql', (route) => {
      const body = route.request().postDataJSON()
      if (body?.query?.includes('TasksByFolder') && body.variables?.folderIds?.length > 1) {
        return route.fulfill({ status: 500, json: { detail: 'Server error' } })
      }
      return route.continue()
    })
    await workfiles.slicer.row('sh020').click({ modifiers: ['ControlOrMeta'] })

    await expect(toast(page, 'Unable to load tasks.')).toBeVisible()

    // picking one folder again shows its tasks
    await workfiles.slicer.row('sh010').click()
    await expect(workfiles.row('lighting')).toBeVisible()
    await expect(page.getByRole('heading', { name: /^Something went wrong/ })).toBeHidden()
  })

  test('the path for a Windows site uses backslashes', async ({ page, api, projectName }) => {
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const task = await api.createTask(projectName, {
      folderId: folder.id,
      name: 'lighting',
      taskType: 'Lighting',
    })
    await api.createWorkfile(projectName, {
      taskId: task.id,
      path: '{root[work]}/sh010/lighting/scene_v001.ma',
    })
    await api.updateProjectAnatomy(projectName, (anatomy) => ({
      ...anatomy,
      roots: [
        {
          name: 'work',
          windows: 'P:\\projects',
          linux: '/mnt/projects',
          darwin: '/Volumes/projects',
        },
      ],
    }))
    // site ids allow only lowercase letters, digits and dashes
    const site = uniqueName('site').toLowerCase().replace(/_/g, '-')
    await api.registerSite(site, 'windows')
    try {
      const workfiles = new WorkfilesPage(page)
      await workfiles.goto(projectName)
      await workfiles.openTask('sh010', 'lighting')
      await workfiles.row('scene_v001.ma').click()

      const path = await workfiles.pathForSite(site)
      await expect(path).toContainText('P:\\projects\\sh010\\lighting\\scene_v001.ma')
    } finally {
      await api.deleteSite(site)
    }
  })

  test('filter the folders by type', async ({ page, api, projectName }) => {
    const sequence = await api.createFolder(projectName, { name: 'sq010', folderType: 'Sequence' })
    await api.createFolder(projectName, {
      name: 'sh010',
      folderType: 'Shot',
      parentId: sequence.id,
    })
    await api.createFolder(projectName, { name: 'hero', folderType: 'Asset' })
    await api.createFolder(projectName, { name: 'refs', folderType: 'Library' })
    const workfiles = new WorkfilesPage(page)
    const { slicer, folderFilter } = workfiles
    await workfiles.goto(projectName)
    await expect(slicer.row('hero')).toBeVisible()

    await slicer.chooseMenuItem('Filter folders')
    await folderFilter.add('Folder Type', 'Shot')
    await folderFilter.close()

    // the sequence stays: it is above a shot
    await expect(slicer.row('hero')).toBeHidden()
    await expect(slicer.row('refs')).toBeHidden()
    await expect(slicer.row('sq010')).toBeVisible()

    // the view keeps the filter, once it is saved
    await expect
      .poll(async () => {
        const settings = await api.getWorkingViewSettings('workfiles', projectName)
        return settings?.hierarchyFilter?.conditions?.length
      })
      .toBe(1)
    await page.reload()
    await expect(slicer.row('sq010')).toBeVisible()
    await expect(slicer.row('hero')).toBeHidden()

    await folderFilter.remove('Folder Type')

    await expect(slicer.row('refs')).toBeVisible()
    await expect(slicer.row('hero')).toBeVisible()
  })

  test('two tasks list the workfiles of both, and a workfile opens its detail', async ({
    page,
    api,
    projectName,
  }) => {
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const workfileIds: Record<string, string> = {}
    for (const name of ['layout', 'comp']) {
      const task = await api.createTask(projectName, { folderId: folder.id, name })
      workfileIds[name] = await api.createWorkfile(projectName, {
        taskId: task.id,
        path: `{root[work]}/sh010/${name}/scene_${name}.ma`,
      })
    }
    const workfiles = new WorkfilesPage(page)
    await workfiles.goto(projectName)
    await workfiles.openTask('sh010', 'layout')
    await expect(workfiles.row('scene_layout.ma')).toBeVisible()
    await expect(workfiles.row('scene_comp.ma')).toBeHidden()

    await workfiles.row('comp').click({ modifiers: ['ControlOrMeta'] })

    await expect(workfiles.row('scene_layout.ma')).toBeVisible()
    await expect(workfiles.row('scene_comp.ma')).toBeVisible()

    await workfiles.row('scene_layout.ma').click()
    const detail = await workfiles.openDetail(workfiles.row('scene_comp.ma'), 'workfile')
    await expect(detail).toContainText(workfileIds.comp)
  })

  test('walk through the folder tree with the mouse, the arrow keys and the filter', async ({
    page,
    api,
    projectName,
  }) => {
    await api.createFolder(projectName, { name: 'assets' })
    const shots = await api.createFolder(projectName, { name: 'shots' })
    const sequence = await api.createFolder(projectName, {
      name: 'sq01',
      folderType: 'Sequence',
      parentId: shots.id,
    })
    for (const [name, task] of [
      ['sh010', 'layout'],
      ['sh020', 'comp'],
    ]) {
      const shot = await api.createFolder(projectName, {
        name,
        folderType: 'Shot',
        parentId: sequence.id,
      })
      await api.createTask(projectName, { folderId: shot.id, name: task })
    }
    const workfiles = new WorkfilesPage(page)
    const { slicer } = workfiles
    await workfiles.goto(projectName)
    await expect(slicer.row('shots')).toBeVisible()
    await expect(slicer.row('sq01')).toBeHidden()

    // alt click opens everything below
    await slicer.expander('shots').click({ modifiers: ['Alt'] })
    await expect(slicer.row('sh010')).toBeVisible()
    await expect(slicer.row('sh020')).toBeVisible()

    // the task list shows which folder is selected
    await slicer.row('sh010').click()
    await expect(workfiles.row('layout')).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await expect(workfiles.row('comp')).toBeVisible()
    await expect(workfiles.row('layout')).toBeHidden()

    // a folder with the selected folder inside stays closed
    await slicer.expander('shots').click()
    await expect(slicer.row('sq01')).toBeHidden()
    await workfiles.row('comp').click()
    await expect(page.getByText('Select a task to see its workfiles')).toBeHidden()
    await expect(slicer.row('sq01')).toBeHidden()

    // the folders above a match stay
    await slicer.openSearch()
    await slicer.searchInput().fill('sh010')
    await expect(slicer.row('sh010')).toBeVisible()
    await expect(slicer.row('sq01')).toBeVisible()
    await expect(slicer.row('shots')).toBeVisible()
    await expect(slicer.row('sh020')).toBeHidden()
    await expect(slicer.row('assets')).toBeHidden()
  })

  test('close a group of tasks and clear the task selection', async ({
    page,
    api,
    projectName,
  }) => {
    for (const name of ['sh010', 'sh020']) {
      const folder = await api.createFolder(projectName, { name, folderType: 'Shot' })
      const task = await api.createTask(projectName, { folderId: folder.id, name: 'comp' })
      await api.createWorkfile(projectName, {
        taskId: task.id,
        path: `{root[work]}/${name}/scene_${name}.ma`,
      })
    }
    const workfiles = new WorkfilesPage(page)
    await workfiles.goto(projectName)
    await workfiles.slicer.row('sh010').click()
    await workfiles.slicer.row('sh020').click({ modifiers: ['ControlOrMeta'] })
    const tasks = workfiles.row('comp')
    const group = tasks.filter({ hasNotText: 'sh0' })
    await expect(tasks).toHaveCount(3)

    await group.click()
    await expect(tasks).toHaveCount(1)
    await expect(group).toBeVisible()
    await group.click()
    await expect(tasks).toHaveCount(3)

    await tasks.filter({ hasText: 'sh020' }).click()
    await expect(workfiles.row('scene_sh020.ma')).toBeVisible()
    await workfiles.clickBelowTasks()
    await expect(workfiles.row('scene_sh020.ma')).toBeHidden()
    await expect(page.getByText('Select a task to see its workfiles')).toBeVisible()
    await expect(tasks).toHaveCount(3)

    // no folder, no tasks
    await workfiles.slicer.row('sh010').click()
    await expect(tasks).toHaveCount(1)
    await workfiles.slicer.row('sh010').click()
    await expect(tasks).toHaveCount(0)
  })

  test('the menu of a task that is not selected opens its detail', async ({
    page,
    api,
    projectName,
  }) => {
    const folder = await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot' })
    await api.createTask(projectName, { folderId: folder.id, name: 'layout' })
    const task = await api.createTask(projectName, { folderId: folder.id, name: 'comp' })
    const workfiles = new WorkfilesPage(page)
    await workfiles.goto(projectName)
    await workfiles.openTask('sh020', 'layout')

    const taskDetail = await workfiles.openDetail(workfiles.row('comp'), 'task')
    await expect(taskDetail).toContainText(task.id)
  })

  test('the folders picked on another page stay picked, and Show details opens the panel', async ({
    page,
    api,
    projectName,
  }) => {
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot' })
    await api.createTask(projectName, { folderId: folder.id, name: 'layout' })
    const workfiles = new WorkfilesPage(page)
    const { slicer } = workfiles
    await page.goto(`/projects/${projectName}/products`)
    await slicer.row('sh010').click()

    await page.getByRole('link', { name: 'Workfiles' }).click()
    await expect(page).toHaveURL(/workfiles/)
    await expect(workfiles.row('layout')).toBeVisible()

    await slicer.row('sh020').click({ button: 'right' })
    await menuItem(page, 'Show details').click()
    const panel = page.locator('.details')
    await expect(panel).toContainText('sh020')
    await panel.getByRole('button', { name: 'close', exact: true }).click()
    await expect(panel).toBeHidden()
    // the panel leaves the picked folder and its tasks alone
    await expect(workfiles.row('layout')).toBeVisible()
  })

  test('search and filter the tasks and the workfiles, and the view keeps the filters', async ({
    page,
    api,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const author = await createUser({
      fullName: 'Nora Quill',
      accessGroups: { [projectName]: [accessGroup] },
    })
    const authorApi = await apiAs(test.info(), author.name, author.password)
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    for (const [name, taskType] of [
      ['anim', 'Animation'],
      ['comp', 'Compositing'],
    ]) {
      const task = await api.createTask(projectName, { folderId: folder.id, name, taskType })
      await api.createWorkfile(projectName, {
        taskId: task.id,
        path: `{root[work]}/sh010/${name}/scene_${name}_v001.ma`,
        attrib: { extension: '.ma' },
      })
      await authorApi.createWorkfile(projectName, {
        taskId: task.id,
        path: `{root[work]}/sh010/${name}/scene_${name}_v002.mb`,
        attrib: { extension: '.mb' },
      })
    }
    await authorApi.dispose()
    const workfilesPage = new WorkfilesPage(page)
    const { tasks, workfiles } = workfilesPage
    await workfilesPage.goto(projectName)
    await workfilesPage.openTask('sh010', 'anim')
    await expect(workfiles.row('_v002')).toBeVisible()

    await tasks.search('com')
    await expect(tasks.row('comp')).toBeVisible()
    await expect(tasks.row('anim')).toBeHidden()
    await tasks.search('')
    await expect(tasks.row('anim')).toBeVisible()

    await workfiles.search('v001')
    await expect(workfiles.row('_v001')).toBeVisible()
    await expect(workfiles.row('_v002')).toBeHidden()
    // the author's name too, also with a part of the file name
    await workfiles.search('nora anim')
    await expect(workfiles.row('_v002')).toBeVisible()
    await expect(workfiles.row('_v001')).toBeHidden()
    await workfiles.search('')

    await tasks.filter('Task Type', 'Animation')
    await expect(tasks.row('anim')).toBeVisible()
    await expect(tasks.row('comp')).toBeHidden()
    await workfiles.filter('File extension', '.ma')
    await expect(workfiles.row('_v001')).toBeVisible()
    await expect(workfiles.row('_v002')).toBeHidden()

    // the working view has them
    await expect
      .poll(async () => {
        const settings = await api.getWorkingViewSettings('workfiles', projectName)
        return [
          settings?.taskFilter?.conditions?.length,
          settings?.workfileFilter?.conditions?.length,
        ]
      })
      .toEqual([1, 1])
    await page.reload()
    await tasks.row('anim').click()
    await expect(tasks.row('comp')).toBeHidden()
    await expect(workfiles.row('_v001')).toBeVisible()
    await expect(workfiles.row('_v002')).toBeHidden()

    // the views menu resets the view, and the filters with it
    await page
      .locator('.icon', { hasText: /^view_quilt$/ })
      .first()
      .click()
    await page
      .locator('li', { hasText: 'Working' })
      .getByRole('button', { name: 'restart_alt', exact: true })
      .click()
    await expect(toast(page, 'View reset to default settings')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(tasks.row('comp')).toBeVisible()
    await expect(workfiles.row('_v002')).toBeVisible()
  })

  test('the details of a workfile: header, status, sections, search, delete and close', async ({
    page,
    api,
    projectName,
  }) => {
    // the default statuses are not for workfiles
    await api.updateProjectAnatomy(projectName, (anatomy) => ({
      ...anatomy,
      statuses: anatomy.statuses.map((status: { name: string; scope: string[] }) =>
        ['Approved', 'In progress'].includes(status.name)
          ? { ...status, scope: [...status.scope, 'workfile'] }
          : status,
      ),
    }))
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const task = await api.createTask(projectName, { folderId: folder.id, name: 'layout' })
    const longName = 'showname_sq010_sh010_character_layout_blocking_with_crowd_simulation'
    const [first, second] = await Promise.all(
      ['v001', 'v002'].map((version) =>
        api.createWorkfile(projectName, {
          taskId: task.id,
          path: `{root[work]}/sh010/layout/${longName}_${version}.ma`,
          status: 'In progress',
          tags: ['crowd'],
          attrib: { extension: '.ma', description: `Notes of ${version}` },
          data: { host_name: 'maya', version: Number(version.slice(1)) },
        }),
      ),
    )
    const workfilesPage = new WorkfilesPage(page)
    const { details, workfiles } = workfilesPage
    await workfilesPage.goto(projectName)
    await workfilesPage.openTask('sh010', 'layout')
    await workfiles.row('v001').click()

    await expect(details.getByRole('heading', { name: `${longName}_v001.ma` })).toBeVisible()
    await expect(details.getByText('crowd', { exact: true })).toBeVisible()
    await expect(details).toContainText('Notes of v001')
    await expect(workfilesPage.detailsRow('Application')).toContainText('maya')
    await expect(workfilesPage.detailsRow('File extension')).toContainText('.ma')
    await expect(workfilesPage.detailsRow('ID')).toContainText(first)

    await details.locator('.status-field').click()
    await page.locator('.options').getByText('Approved', { exact: true }).click()
    await expect(details.locator('.status-field')).toContainText('Approved')
    await page.reload()
    await workfilesPage.tasks.row('layout').click()
    await workfiles.row('v001').click()
    await expect(details.locator('.status-field')).toContainText('Approved')

    // the search leaves the rows that match
    await details.getByTestId('panel-tab-search-toggle').click()
    await details.getByPlaceholder('Search attributes and details...').fill('maya')
    await expect(workfilesPage.detailsRow('Application')).toBeVisible()
    await expect(details.getByText('Task ID', { exact: true })).toBeHidden()

    // delete the second one from the menu
    await workfiles.row('v002').click()
    await expect(details.getByRole('heading', { name: `${longName}_v002.ma` })).toBeVisible()
    await details.getByRole('button', { name: 'More actions' }).click()
    await menuItem(page, 'Delete file').click()
    await confirmDialog(page).getByRole('button', { name: 'Delete' }).click()
    await expect(workfiles.row('v002')).toBeHidden()
    await expect(page.getByText('Select a workfile to see its details')).toBeVisible()
    expect(await api.workfileExists(projectName, second)).toBe(false)

    await workfiles.row('v001').click()
    await details.getByRole('button', { name: 'close', exact: true }).click()
    await expect(page.getByText('Select a workfile to see its details')).toBeVisible()
  })
})
