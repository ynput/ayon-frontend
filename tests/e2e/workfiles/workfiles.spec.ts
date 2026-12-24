import type { Locator } from '@playwright/test'
import { toast, uniqueName } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { WorkfilesPage } from '../pages/WorkfilesPage'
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

    // each workfile has the colour of its task
    const iconColor = (row: Locator) =>
      row
        .locator('.icon')
        .first()
        .evaluate((icon) => getComputedStyle(icon).color)
    const [layoutColor, compColor] = await Promise.all(
      ['layout', 'comp'].map(async (task) => {
        const color = await iconColor(workfiles.row(task).filter({ hasNotText: 'scene_' }))
        await expect.poll(() => iconColor(workfiles.row(`scene_${task}.ma`))).toBe(color)
        return color
      }),
    )
    expect(layoutColor).not.toBe(compColor)

    await workfiles.row('scene_layout.ma').click()
    const detail = await workfiles.openDetail(workfiles.row('scene_comp.ma'), 'workfile')
    await expect(detail).toContainText(workfileIds.comp)
  })
})
