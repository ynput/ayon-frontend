import { expect, test } from '../fixtures'
import { uniqueName } from '@ynput/ayon-e2e'
import { hasPowerpack } from '../pages/ListsPage'
import { ProjectMenu } from '../pages/ProjectMenu'

test.describe('project menu', () => {
  test('Escape and a click beside it close the menu, and shortcuts work again', async ({
    page,
  }) => {
    const menu = new ProjectMenu(page)
    await page.goto('/dashboard/tasks')

    await menu.open()
    await page.keyboard.press('Escape')
    await expect(menu.root).toBeHidden()

    await menu.open()
    await menu.clickBeside()
    await expect(menu.root).toBeHidden()
    await expect(page).toHaveURL(/\/dashboard\/tasks/)

    await page.keyboard.type('mm', { delay: 50 })
    await expect(page).toHaveURL(/\/market/)
  })

  test('picking a project opens it and closes the menu', async ({ page, projectName }) => {
    const menu = new ProjectMenu(page)
    await page.goto('/dashboard/tasks')
    await menu.open()
    await menu.search(projectName)

    await menu.row(projectName).click()

    await expect(page).toHaveURL(new RegExp(`/projects/${projectName}/`))
    await expect(menu.root).toBeHidden()
  })

  test('a collapsed folder is still collapsed when the menu opens again', async ({
    page,
    api,
    projectName,
  }) => {
    test.skip(!(await hasPowerpack(api)), 'project folders need the powerpack addon')
    // projects other tests create would reload the list, which expands every folder
    await page.routeWebSocket('**/ws', () => {})
    const label = uniqueName('folder')
    const { id: folderId } = await api.post('/api/projectFolders', { label })
    try {
      await api.post('/api/projectFolders/assign', { folderId, projectNames: [projectName] })
      // only this test's folder, so the server's other ones don't push it out of view
      await page.route('**/api/projectFolders', async (route) => {
        const response = await route.fetch()
        const json = await response.json()
        json.folders = json.folders.filter((folder: any) => folder.id === folderId)
        await route.fulfill({ response, json })
      })
      const menu = new ProjectMenu(page)
      await page.goto('/dashboard/tasks')
      await menu.open()
      await expect(menu.row(projectName)).toBeVisible()

      await menu.folderExpander(label).click()
      await expect(menu.row(projectName)).toBeHidden()
      await page.keyboard.press('Escape')
      await expect(menu.root).toBeHidden()
      await menu.open()

      await expect(menu.folderExpander(label)).toHaveText('chevron_right')
      await expect(menu.row(projectName)).toBeHidden()
    } finally {
      await api.delete(`/api/projectFolders/${folderId}`)
    }
  })
})
