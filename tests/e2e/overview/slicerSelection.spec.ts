import { expect, test } from '../fixtures'
import { OverviewPage } from '../pages/OverviewPage'

test('a folder selected in the slicer is a row of the hierarchy table', async ({
  page,
  api,
  projectName,
}) => {
  // sq010 > sh010, sh020, with the layout task directly on sq010 and comp on sh010
  const sq010 = await api.createFolder(projectName, { name: 'sq010', folderType: 'Sequence' })
  const sh010 = await api.createFolder(projectName, {
    name: 'sh010',
    folderType: 'Shot',
    parentId: sq010.id,
  })
  await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot', parentId: sq010.id })
  await api.createTask(projectName, { folderId: sq010.id, name: 'layout', taskType: 'Layout' })
  await api.createTask(projectName, { folderId: sh010.id, name: 'comp', taskType: 'Compositing' })
  await api.createFolder(projectName, { name: 'assets', folderType: 'Folder' })

  const overview = new OverviewPage(page)
  await overview.goto(projectName)
  await expect(overview.row('assets')).toBeVisible()

  await overview.toggleSidebarFolder('sq010')

  // the selected folder itself is listed, so it can be opened and edited
  await expect(overview.row('sq010')).toBeVisible()
  await expect(overview.row('assets')).toBeHidden()
  await overview.selectRow('sq010')

  // its shots and its own tasks are under it, each listed once
  await overview.expand('sq010')
  await expect(overview.row('sh010')).toBeVisible()
  await expect(overview.row('sh020')).toBeVisible()
  await expect(overview.row('layout')).toHaveCount(1)

  await overview.expand('sh010')
  await expect(overview.row('comp')).toHaveCount(1)

  // collapsing the folder hides them, so none of them is a root row
  await overview.nameCell('sq010').locator('.expander').click()
  await expect(overview.row('sh010')).toBeHidden()
  await expect(overview.row('layout')).toBeHidden()
})
