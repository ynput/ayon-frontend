import { expect, test } from '../fixtures'
import { OverviewPage } from '../pages/OverviewPage'
import { holdGraphql } from '../support/holdFolderTasks'

const REFERENCE = 'reference|task|task'
const REFERENCE_IN = 'link_reference_task_task_in'

test.describe('overview link columns', () => {
  test('tasks shown while links are loading get their links, and links added to them show', async ({
    page,
    api,
    projectName,
  }) => {
    await api.createLinkType(projectName, REFERENCE)
    const sh010 = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const sh020 = await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot' })
    const layout = await api.createTask(projectName, { folderId: sh010.id, name: 'layout' })
    const anim = await api.createTask(projectName, { folderId: sh020.id, name: 'anim' })
    const comp = await api.createTask(projectName, { folderId: sh020.id, name: 'comp' })
    await api.createLink(projectName, { linkType: REFERENCE, input: layout.id, output: anim.id })
    await api.setWorkingViewColumns('overview', projectName, ['name', REFERENCE_IN])
    const overview = new OverviewPage(page)
    await overview.goto(projectName)

    // the links of sh010's tasks answer only after the hierarchy shows sh020's tasks
    const sh010Links = await holdGraphql(
      page,
      (body) =>
        body.operationName === 'GetTasksLinks' && !!body.variables?.entityIds?.includes(layout.id),
    )
    await overview.toggleSidebarFolder('sh010')
    await sh010Links.responseCaptured
    try {
      await overview.toggleSidebarFolder('sh020')
      // an interaction with the new rows gives them time to ask for their links while the first request is held
      await overview.selectRow('comp')
    } finally {
      sh010Links.release()
    }

    await expect(overview.cell('anim', REFERENCE_IN)).toContainText('layout', { timeout: 15_000 })

    await overview.cell('comp', REFERENCE_IN).dblclick()
    const editor = page.locator('.links-widget-popup')
    await editor.getByPlaceholder('Search tasks...').fill('layout')
    await editor.locator('[tabindex="0"]').filter({ hasText: 'layout' }).first().click()

    await expect
      .poll(() => api.listLinkedIds(projectName, 'task', comp.id, 'in'))
      .toEqual([layout.id])
    await page.keyboard.press('Escape')
    await expect(overview.cell('comp', REFERENCE_IN)).toContainText('layout')
  })
})
