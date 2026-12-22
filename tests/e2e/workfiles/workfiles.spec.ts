import { toast, uniqueName } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { WorkfilesPage } from '../pages/WorkfilesPage'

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

    await workfiles.row('sh020').click({ modifiers: ['ControlOrMeta'] })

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
    await workfiles.row('sh020').click({ modifiers: ['ControlOrMeta'] })

    await expect(toast(page, 'Unable to load tasks.')).toBeVisible()

    // picking one folder again shows its tasks
    await workfiles.row('sh010').click()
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
    await workfiles.gotoFromProjectsManager(projectName)
    await expect(workfiles.row('hero')).toBeVisible()

    await workfiles.toggleFolderTypes('Shot')

    // the sequence stays: it is above a shot
    await expect(workfiles.row('hero')).toBeHidden()
    await expect(workfiles.row('refs')).toBeHidden()
    await expect(workfiles.row('sq010')).toBeVisible()

    await workfiles.toggleFolderTypes('Asset')

    await expect(workfiles.row('hero')).toBeVisible()
    await expect(workfiles.row('sq010')).toBeVisible()
    await expect(workfiles.row('refs')).toBeHidden()

    await workfiles.clearFolderTypes()

    await expect(workfiles.row('refs')).toBeVisible()
    await expect(workfiles.row('hero')).toBeVisible()
    await expect(workfiles.row('sq010')).toBeVisible()

    await workfiles.toggleFolderTypes('Select All', 'Library')

    // every type is ticked but the library's
    await expect(workfiles.row('refs')).toBeHidden()
    await expect(workfiles.row('hero')).toBeVisible()
    await expect(workfiles.row('sq010')).toBeVisible()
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
    await workfiles.goto(projectName)
    await expect(workfiles.row('shots')).toBeVisible()
    await expect(workfiles.row('sq01')).toBeHidden()

    // alt click opens everything below
    await workfiles.expander(workfiles.row('shots')).click({ modifiers: ['Alt'] })
    await expect(workfiles.row('sh010')).toBeVisible()
    await expect(workfiles.row('sh020')).toBeVisible()

    // the task list shows which folder is selected
    await workfiles.row('sh010').click()
    await expect(workfiles.row('layout')).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await expect(workfiles.row('comp')).toBeVisible()
    await expect(workfiles.row('layout')).toBeHidden()

    // a folder with the selected folder inside stays closed
    await workfiles.expander(workfiles.row('shots')).click()
    await expect(workfiles.row('sq01')).toBeHidden()
    await workfiles.row('comp').click()
    await expect(page.getByText('Select a task to see its workfiles')).toBeHidden()
    await expect(workfiles.row('sq01')).toBeHidden()

    // the folders above a match stay
    await page.getByPlaceholder('Filter folders').fill('sh010')
    await expect(workfiles.row('sh010')).toBeVisible()
    await expect(workfiles.row('sq01')).toBeVisible()
    await expect(workfiles.row('shots')).toBeVisible()
    await expect(workfiles.row('sh020')).toBeHidden()
    await expect(workfiles.row('assets')).toBeHidden()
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
    await workfiles.row('sh010').click()
    await workfiles.row('sh020').click({ modifiers: ['ControlOrMeta'] })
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
  })

  test('the menus of a folder and a task that are not selected open their detail', async ({
    page,
    api,
    projectName,
  }) => {
    await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const folder = await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot' })
    await api.createTask(projectName, { folderId: folder.id, name: 'layout' })
    const task = await api.createTask(projectName, { folderId: folder.id, name: 'comp' })
    const workfiles = new WorkfilesPage(page)
    await workfiles.goto(projectName)
    await workfiles.row('sh010').click()

    const folderDetail = await workfiles.openDetail(workfiles.row('sh020'), 'folder')
    await expect(folderDetail).toContainText(folder.id)
    await folderDetail.getByRole('button', { name: 'close', exact: true }).click()
    await expect(folderDetail).toBeHidden()

    await workfiles.row('layout').click()
    const taskDetail = await workfiles.openDetail(workfiles.row('comp'), 'task')
    await expect(taskDetail).toContainText(task.id)
  })
})
