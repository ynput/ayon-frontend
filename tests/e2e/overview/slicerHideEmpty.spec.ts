import { expect, test } from '../fixtures'
import { HierarchySlicer } from '../pages/HierarchySlicer'
import { OverviewPage } from '../pages/OverviewPage'

test('the task type slicer can hide rows with no tasks', async ({ page, api, projectName }) => {
  const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  await api.createTask(projectName, { folderId: folder.id, name: 'anim', taskType: 'Animation' })
  await api.setWorkingViewSettings('overview', projectName, {
    sliceType: 'taskType',
    sliceTypes: ['taskType'],
    hideEmptySliceRows: false,
  })

  const overview = new OverviewPage(page)
  const slicer = new HierarchySlicer(page)
  await overview.goto(projectName)
  await expect(slicer.row('Animation')).toBeVisible()
  await expect(slicer.row('Compositing')).toBeVisible()

  await slicer.chooseMenuItem('Hide empty rows')
  await expect(slicer.row('Compositing')).toBeHidden()
  await expect(slicer.row('Animation')).toBeVisible()
  await expect(slicer.pinned('hide-empty')).toBeVisible()
  await expect
    .poll(async () => (await api.getWorkingViewSettings('overview', projectName))?.hideEmptySliceRows)
    .toBe(true)

  await slicer.pinned('hide-empty').click()
  await expect(slicer.row('Compositing')).toBeVisible()
  await expect(slicer.pinned('hide-empty')).toBeHidden()
})
