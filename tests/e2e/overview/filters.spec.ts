import { dialog } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { AyonApi } from '../support/api'
import { OverviewPage } from '../pages/OverviewPage'
import { DetailsPanel } from '../pages/DetailsPanel'
import { toast } from '@ynput/ayon-e2e'

const createShot = async (api: AyonApi, projectName: string, tasks: [string, string, string][]) => {
  const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  for (const [name, taskType, status] of tasks) {
    await api.createTask(projectName, { folderId: folder.id, name, taskType, status })
  }
  await api.createFolder(projectName, { name: 'props' })
  return folder
}

const savedFilter = (api: AyonApi, projectName: string) => async () =>
  (await api.getWorkingViewSettings('overview', projectName))?.filter?.conditions ?? []

test.describe('overview filters', () => {
  test('filter tasks by status', async ({ page, api, projectName }) => {
    await createShot(api, projectName, [
      ['anim', 'Animation', 'In progress'],
      ['comp', 'Compositing', 'Not ready'],
    ])
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await expect(overview.row('props')).toBeVisible()

    await overview.addFilter('Task', 'Status', 'In progress')

    await overview.filters.expectChip('Task Status', 'In progress')
    await expect(overview.row('props')).toBeHidden()
    await overview.expand('sh010')
    await expect(overview.row('anim')).toBeVisible()
    await expect(overview.row('comp')).toBeHidden()
    await expect
      .poll(savedFilter(api, projectName))
      .toEqual([{ key: 'task_status', value: ['In progress'], operator: 'in' }])
  })

  test('combine a status and a task type filter', async ({ page, api, projectName }) => {
    await createShot(api, projectName, [
      ['anim', 'Animation', 'In progress'],
      ['comp', 'Compositing', 'In progress'],
      ['fx', 'FX', 'Not ready'],
    ])
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.addFilter('Task', 'Status', 'In progress')
    await overview.expand('sh010')
    await expect(overview.row('anim')).toBeVisible()

    await overview.addFilter('Task', 'Task Type', 'Compositing')

    await overview.filters.expectChip('Task Type', 'Compositing')
    await expect(overview.row('comp')).toBeVisible()
    await expect(overview.row('anim')).toBeHidden()
    await expect(overview.row('fx')).toBeHidden()
    await expect.poll(savedFilter(api, projectName)).toEqual([
      { key: 'task_status', value: ['In progress'], operator: 'in' },
      { key: 'task_taskType', value: ['Compositing'], operator: 'in' },
    ])
  })

  test('typed text in an enum filter matches the labels of its items', async ({
    page,
    api,
    projectName,
  }) => {
    // an enum item's label can differ from its stored value: relabel one for this page only
    await page.route('**/api/info?full=true', async (route) => {
      const response = await route.fetch()
      const json = await response.json()
      const priority = json.attributes?.find((a: any) => a.name === 'priority')
      const urgent = priority?.data.enum?.find((item: any) => item.value === 'urgent')
      if (urgent) urgent.label = 'Rush job'
      await route.fulfill({ response, json })
    })
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    for (const [name, priority] of [
      ['anim', 'urgent'],
      ['comp', 'low'],
    ]) {
      await api.createTask(projectName, {
        folderId: folder.id,
        name,
        taskType: 'Animation',
        attrib: { priority },
      })
    }
    const overview = new OverviewPage(page)
    await overview.goto(projectName)

    await overview.filters.addTypedText('Task', 'Priority', 'rush')

    await overview.expand('sh010')
    await expect(overview.row('anim')).toBeVisible()
    await expect(overview.row('comp')).toBeHidden()
    await overview.filters.expectChip('Task Priority', 'Rush job')
    await expect
      .poll(savedFilter(api, projectName))
      .toEqual([{ key: 'task_attrib.priority', value: ['urgent'], operator: 'in' }])

    await page.reload()
    await overview.filters.expectChip('Task Priority', 'Rush job')
  })

  test('an enum item is listed when its stored value is typed', async ({ page, projectName }) => {
    // an enum item's label can differ from its stored value: relabel one for this page only
    await page.route('**/api/info?full=true', async (route) => {
      const response = await route.fetch()
      const json = await response.json()
      const priority = json.attributes?.find((a: any) => a.name === 'priority')
      const urgent = priority?.data.enum?.find((item: any) => item.value === 'urgent')
      if (urgent) urgent.label = 'Rush job'
      await route.fulfill({ response, json })
    })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)

    const values = await overview.filters.typeValue('Task', 'Priority', 'urgent')

    await expect(values.filter({ hasText: 'Rush job' })).toBeVisible()
    await expect(values.filter({ hasText: 'Low' })).toHaveCount(0)
  })

  test('removing a filter shows all rows again', async ({ page, api, projectName }) => {
    await createShot(api, projectName, [
      ['anim', 'Animation', 'In progress'],
      ['comp', 'Compositing', 'Not ready'],
    ])
    await api.setWorkingViewSettings('overview', projectName, {
      filter: {
        operator: 'and',
        conditions: [{ key: 'task_status', value: ['In progress'], operator: 'in' }],
      },
    })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.filters.expectChip('Task Status', 'In progress')
    await expect(overview.row('props')).toBeHidden()

    await overview.removeFilter('Task Status')

    await expect(overview.row('props')).toBeVisible()
    await overview.expand('sh010')
    await expect(overview.row('anim')).toBeVisible()
    await expect(overview.row('comp')).toBeVisible()
    await expect.poll(savedFilter(api, projectName)).toEqual([])
  })

  test('a new folder hidden by the filters shows until its highlight ends', async ({
    page,
    api,
    projectName,
  }) => {
    await createShot(api, projectName, [['anim', 'Animation', 'In progress']])
    await api.setWorkingViewSettings('overview', projectName, {
      filter: {
        operator: 'and',
        conditions: [{ key: 'task_status', value: ['In progress'], operator: 'in' }],
      },
    })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await expect(overview.row('sh010')).toBeVisible()
    await expect(overview.row('props')).toBeHidden()

    await overview.createFolder({ label: 'newset' })

    // shown and selected, with its details open
    await expect(overview.row('newset')).toBeVisible()
    await expect(overview.nameCell('newset')).toHaveClass(/selected/)
    await new DetailsPanel(page).expectOpenFor('newset')

    // then the filters hide it, and a toast says why
    await expect(overview.row('newset')).toBeHidden({ timeout: 10_000 })
    const hidden = toast(page, '"newset" does not match the current filters.')
    await expect(hidden).toBeVisible()

    // back in the table, selected again
    await hidden.getByRole('button', { name: 'Clear filters' }).click()
    await expect(overview.row('newset')).toBeVisible()
    await expect(overview.nameCell('newset')).toHaveClass(/selected/)
    await expect(overview.row('props')).toBeVisible()
    await expect.poll(savedFilter(api, projectName)).toEqual([])
  })

  test('a new task hidden by the filters shows until its highlight ends', async ({
    page,
    api,
    projectName,
  }) => {
    await createShot(api, projectName, [['anim', 'Animation', 'In progress']])
    await api.setWorkingViewSettings('overview', projectName, {
      filter: {
        operator: 'and',
        conditions: [{ key: 'task_status', value: ['In progress'], operator: 'in' }],
      },
    })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.selectRow('sh010')

    // new tasks start in the first status, which the filter leaves out
    await overview.createTask({ label: 'layout' })

    // the folder opens to show it, selected, with its details open
    await expect(overview.row('layout')).toBeVisible()
    await expect(overview.row('anim')).toBeVisible()
    await expect(overview.nameCell('layout')).toHaveClass(/selected/)
    await new DetailsPanel(page).expectOpenFor('layout')

    await expect(overview.row('layout')).toBeHidden({ timeout: 10_000 })
    await expect(toast(page, '"layout" does not match the current filters.')).toBeVisible()
    await expect(overview.row('anim')).toBeVisible()
  })

  test('filter by a custom date range', async ({ page, api, projectName }) => {
    // the range calendar opens on this month
    const month = new Date().toISOString().slice(0, 8)
    for (const [name, day] of Object.entries({ early: '05', middle: '15', late: '25' }))
      await api.createFolder(projectName, {
        name,
        attrib: { startDate: `${month}${day}T00:00:00Z` },
      })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await expect(overview.row('early')).toBeVisible()

    await overview.addFilter('Folder', 'Start date', 'Custom range...')
    const range = dialog(page, 'Start date')
    const day = (name: RegExp) => range.getByRole('grid').first().getByRole('gridcell', { name })
    await day(/ 10th, /).click()
    await day(/ 20th, /).click()
    await range.getByRole('button', { name: 'Confirm' }).click()

    await expect(range).toBeHidden()
    await expect(overview.nameCells()).toHaveText([/middle$/])
    // clicking the chip opens the range again; Escape closes only the dialog
    await overview.filters.chip('Folder Start date').click()
    await expect(day(/ 10th, /)).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Escape')
    await expect(range).toBeHidden()
    await expect(overview.nameCells()).toHaveText([/middle$/])
  })

  test('selecting a folder in the hierarchy sidebar shows only its content', async ({
    page,
    api,
    projectName,
  }) => {
    const sequence = await api.createFolder(projectName, { name: 'sq010', folderType: 'Sequence' })
    const shot = await api.createFolder(projectName, {
      name: 'sh010',
      folderType: 'Shot',
      parentId: sequence.id,
    })
    await api.createTask(projectName, { folderId: shot.id, name: 'anim', taskType: 'Animation' })
    await api.createFolder(projectName, { name: 'props' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await expect(overview.row('props')).toBeVisible()

    await overview.toggleSidebarFolder('sq010')

    await expect(overview.nameCells()).toHaveText([/sh010$/])
    await overview.expand('sh010')
    await expect(overview.nameCells()).toHaveText([/sh010$/, /anim$/])

    await overview.toggleSidebarFolder('sq010')

    await expect(overview.row('props')).toBeVisible()
    await expect(overview.row('sq010')).toBeVisible()
  })
})
