import type { Page } from '@playwright/test'
import { dialog, menuItem } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { HierarchySlicer } from '../pages/HierarchySlicer'

// The page of a classic addon: it lists the folders and tasks AYON tells it are picked
const ADDON_PAGE = `<!doctype html><body style="color: white">
  <p id="folders"></p><p id="picked"></p>
  <button onclick="pick('folderPicker')">Pick folder</button>
  <button onclick="pick('taskPicker')">Pick task</button>
  <button onclick="parent.postMessage({ action: 'request_context' })">Ask again</button>
  <script>
    const show = (id, value) => (document.getElementById(id).textContent = JSON.stringify(value))
    const pick = (type) => parent.modalRequest(type, (value) => show('picked', value))
    window.addEventListener('message', ({ data }) => {
      if (data.context) show('folders', data.context.focused.folders)
    })
  </script></body>`

/** Gives an addon of the production bundle a classic project page, for this page only */
const openClassicAddon = async (page: Page, projectName: string, sidebar?: string) => {
  let name = ''
  await page.route(
    (url) => url.pathname === '/api/addons',
    async (route) => {
      const response = await route.fetch()
      const json = await response.json()
      const addon = json.addons.find((a: { name: string }) => a.name === name)
      addon.versions[addon.productionVersion].frontendScopes = { project: { sidebar } }
      await route.fulfill({ response, json })
    },
  )
  const { addons } = await (await page.request.get('/api/addons')).json()
  name = addons.find((a: { productionVersion?: string }) => a.productionVersion).name
  await page.route(`**/addons/${name}/*/frontend/**`, (route) =>
    route.fulfill({ contentType: 'text/html', body: ADDON_PAGE }),
  )
  await page.goto(`/projects/${projectName}/addon/${name}`)
  const addon = page.frameLocator('iframe')
  await expect(addon.getByRole('button', { name: 'Pick folder' })).toBeVisible({ timeout: 30_000 })
  return addon
}

test.describe('classic addon pages', () => {
  test('the folders picked in the sidebar go to the addon', async ({ page, api, projectName }) => {
    const [sh010, sh020] = await Promise.all(
      ['sh010', 'sh020'].map((name) =>
        api.createFolder(projectName, { name, folderType: 'Shot' }),
      ),
    )
    const addon = await openClassicAddon(page, projectName, 'hierarchy')
    const slicer = new HierarchySlicer(page)

    await slicer.row('sh010').click()
    await expect(addon.locator('#folders')).toHaveText(JSON.stringify([sh010.id]))
    await slicer.row('sh020').click()
    await expect(addon.locator('#folders')).toHaveText(JSON.stringify([sh020.id]))

    // asked again, AYON answers with the folder picked now
    await addon.getByRole('button', { name: 'Ask again' }).click()
    await page.waitForTimeout(500)
    await expect(addon.locator('#folders')).toHaveText(JSON.stringify([sh020.id]))

    await slicer.row('sh010').click({ button: 'right' })
    await menuItem(page, 'Show details').click()
    await expect(page.locator('.details')).toContainText('sh010')
    // the addon stays as it is
    await expect(addon.locator('#folders')).toHaveText(JSON.stringify([sh020.id]))
  })

  test('an addon without the sidebar lets the user pick a folder and a task', async ({
    page,
    api,
    projectName,
  }) => {
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot' })
    const task = await api.createTask(projectName, { folderId: folder.id, name: 'layout' })
    const addon = await openClassicAddon(page, projectName)
    const slicer = new HierarchySlicer(page)
    await expect(slicer.header).toBeHidden()

    await addon.getByRole('button', { name: 'Pick folder' }).click()
    const folderDialog = dialog(page, 'Select folder')
    await slicer.openSearch()
    await slicer.searchInput().fill('sh010')
    await expect(slicer.row('sh020')).toBeHidden()
    await slicer.row('sh010').click()
    await folderDialog.getByRole('button', { name: 'Select' }).click()
    await expect(folderDialog).toBeHidden()
    await expect(addon.locator('#picked')).toHaveText(JSON.stringify(folder.id))

    await addon.getByRole('button', { name: 'Pick task' }).click()
    const taskDialog = dialog(page, 'Select task')
    await taskDialog.getByRole('row').filter({ hasText: 'layout' }).click()
    await taskDialog.getByRole('button', { name: 'Select' }).click()
    await expect(addon.locator('#picked')).toHaveText(JSON.stringify(task.id))
  })
})
