import { expect, test } from '../fixtures'
import { AyonApi } from '../support/api'
import { OverviewPage } from '../pages/OverviewPage'

const workingView = (api: AyonApi, projectName: string) => () =>
  api.getWorkingViewSettings('overview', projectName)

const columnWidth = (api: AyonApi, projectName: string, column: string) => async () =>
  (await workingView(api, projectName)())?.columns?.find((c: any) => c.name === column)?.width

const columnVisibility = (api: AyonApi, projectName: string, column: string) => async () =>
  (await workingView(api, projectName)())?.columns?.find((c: any) => c.name === column)?.visible

test.describe('overview table view', () => {
  test('show a hidden attribute column', async ({ page, api, projectName }) => {
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.updateFolder(projectName, folder.id, { attrib: { fps: 24 } })
    // tasks load only the attributes of the shown columns: the new column is filled in for them
    const comp = await api.createTask(projectName, { folderId: folder.id, name: 'comp' })
    await api.updateTask(projectName, comp.id, { attrib: { fps: 30 } })
    await api.createTask(projectName, { folderId: folder.id, name: 'anim' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')
    await expect(overview.cell('comp', 'name')).toBeVisible()
    await expect(overview.columnHeader('attrib_fps')).toBeHidden()

    await overview.showColumn('FPS', 'Attributes')

    await expect(overview.columnHeader('attrib_fps')).toContainText('FPS')
    await expect(overview.cell('sh010', 'attrib_fps')).toHaveText('24')
    await expect(overview.cell('comp', 'attrib_fps')).toHaveText('30')
    // inherited from the folder
    await expect(overview.cell('anim', 'attrib_fps')).toHaveText('24')
    await expect.poll(columnVisibility(api, projectName, 'attrib_fps')).toBe(true)
  })

  test('hide a column from its header menu', async ({ page, api, projectName }) => {
    await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await expect(overview.columnHeader('attrib_priority')).toBeVisible()

    await overview.columnMenu('attrib_priority', 'Hide column')

    await expect(overview.columnHeader('attrib_priority')).toBeHidden()
    await expect(overview.columnHeader('status')).toBeVisible()
    await expect.poll(columnVisibility(api, projectName, 'attrib_priority')).toBe(false)
  })

  test('resize a column and keep its width after a reload', async ({ page, api, projectName }) => {
    await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    const header = overview.columnHeader('status')
    const widthOf = async () => (await header.boundingBox())!.width
    const before = await widthOf()

    await overview.resizeColumn('status', 100)

    await expect.poll(widthOf).toBeGreaterThan(before + 90)
    await expect
      .poll(async () => (await columnWidth(api, projectName, 'status')()) ?? 0)
      .toBeGreaterThan(before + 90)
    const saved = (await columnWidth(api, projectName, 'status')()) as number

    await overview.goto(projectName)
    await expect.poll(async () => Math.abs((await widthOf()) - saved)).toBeLessThan(2)
  })

  // FLAG (app bug): the first column change saves the columns in definition order, not the displayed order
  // fixed in ynput/ayon-frontend#2399, switch back to test() once it is merged
  test.fixme(
    'hiding a column keeps the order of the others',
    async ({ page, api, projectName }) => {
      await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
      const overview = new OverviewPage(page)
      await overview.goto(projectName)
      const before = await overview.columnIds()
      expect(before).toContain('attrib_priority')

      await overview.columnMenu('attrib_priority', 'Hide column')
      await expect.poll(columnVisibility(api, projectName, 'attrib_priority')).toBe(false)

      // the page briefly keeps the old order until the saved view comes back, so check after a reload
      await overview.goto(projectName)
      await expect(overview.columnHeader('status')).toBeVisible()
      await expect(overview.columnHeader('attrib_priority')).toBeHidden()
      expect(await overview.columnIds()).toEqual(before.filter((id) => id !== 'attrib_priority'))
    },
  )

  test('group tasks by status', async ({ page, api, projectName }) => {
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    for (const [name, status] of [
      ['anim', 'In progress'],
      ['comp', 'Not ready'],
      ['fx', 'In progress'],
    ]) {
      await api.createTask(projectName, { folderId: folder.id, name, taskType: 'Generic', status })
    }
    const overview = new OverviewPage(page)
    await overview.goto(projectName)

    await overview.groupBy('Status')

    await expect(overview.groupRow('In progress')).toContainText('2 (67%)')
    await expect(overview.groupRow('Not ready')).toContainText('1 (33%)')
    await expect.poll(async () => (await workingView(api, projectName)())?.groupBy).toBe('status')
    await overview.expand('In progress')
    await expect(overview.row('anim')).toBeVisible()
    await expect(overview.row('fx')).toBeVisible()
    await expect(overview.row('comp')).toBeHidden()
  })

  // the rows are put into their groups by their attribute value, so the tasks load the group-by
  // attribute even when its column is hidden
  test('group tasks by an attribute whose column is hidden', async ({ page, api, projectName }) => {
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    for (const [name, priority] of [
      ['anim', 'high'],
      ['comp', 'low'],
      ['fx', 'high'],
    ]) {
      const task = await api.createTask(projectName, { folderId: folder.id, name })
      await api.updateTask(projectName, task.id, { attrib: { priority } })
    }
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.columnMenu('attrib_priority', 'Hide column')
    await expect.poll(columnVisibility(api, projectName, 'attrib_priority')).toBe(false)

    await overview.groupBy('Priority')

    await expect(overview.groupRow('High')).toContainText('2 (67%)')
    await expect(overview.groupRow('Low')).toContainText('1 (33%)')
    await overview.expand('High')
    await expect(overview.row('anim')).toBeVisible()
    await expect(overview.row('fx')).toBeVisible()
    await expect(overview.row('comp')).toBeHidden()
    await overview.expand('Low')
    await expect(overview.row('comp')).toBeVisible()
  })
})
