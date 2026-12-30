import { Page } from '@playwright/test'
import { dialog, menuItem } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { AyonApi } from '../support/api'
import { requireAddon } from '../support/addons'
import { clickCalendarDay } from '../support/calendar'
import { OverviewPage } from '../pages/OverviewPage'

const setup = async (api: AyonApi, projectName: string) => {
  const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  const task = await api.createTask(projectName, {
    folderId: folder.id,
    name: 'layout',
    taskType: 'Layout',
  })
  return { folder, task }
}

const openTask = async (page: Page, projectName: string) => {
  const overview = new OverviewPage(page)
  await overview.goto(projectName)
  await overview.expand('sh010')
  const panel = await overview.openDetails('layout')
  return { overview, panel }
}

test.describe('details panel', () => {
  test('the more menu lists its actions in sections and opens View data', async ({
    page,
    api,
    projectName,
  }) => {
    await setup(api, projectName)
    const { panel } = await openTask(page, projectName)
    // the slot inspector finds addons' items by the button's slot
    await expect(panel.moreButton).toHaveAttribute('data-ayon-trigger', 'detailsPanel.menuItem')

    const labels = await panel.openMoreMenu()
    expect(labels).toContain('Upload thumbnail')
    // View data is after the entity's own actions (Share), in the last sections
    expect(labels.indexOf('View data')).toBeGreaterThan(labels.indexOf('Share'))
    await expect(page.locator('#ayon-menu-content hr')).not.toHaveCount(0)

    await menuItem(page, 'View data').click()
    await expect(page.locator('#ayon-menu-content')).toBeHidden()
    await expect(dialog(page, 'task detail')).toBeVisible()
  })

  test('change the priority', async ({ page, api, projectName }) => {
    const { task } = await setup(api, projectName)
    // only the columns the test reads: with the panel open, columns past the visible ones are not rendered
    await api.setWorkingViewColumns('overview', projectName, ['name', 'attrib_priority'])
    const { overview, panel } = await openTask(page, projectName)

    await panel.setPriority('urgent', 'Urgent')

    await expect(overview.cell('layout', 'attrib_priority')).toContainText('Urgent')
    await expect
      .poll(async () => (await api.getTask(projectName, task.id)).attrib.priority)
      .toBe('urgent')
  })

  test('open subtasks while the planner module is still loading', async ({
    page,
    api,
    projectName,
  }) => {
    await requireAddon(api, 'planner')
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.createTask(projectName, {
      folderId: folder.id,
      name: 'layout',
      taskType: 'Layout',
      data: { subtasks: [{ name: 'sky', label: 'Sky is flat' }] },
    })
    let releaseModule = () => {}
    const moduleHeld = new Promise<void>((resolve) => (releaseModule = resolve))
    await page.route('**/SubtasksManager-*.js', async (route) => {
      await moduleHeld
      await route.continue()
    })
    const moduleRequested = page.waitForRequest('**/SubtasksManager-*.js')

    const { panel } = await openTask(page, projectName)
    await moduleRequested
    await panel.openTab('subtasks')
    releaseModule()

    await expect(panel.root.getByText('Sky is flat')).toBeVisible()
    await expect(page.getByText('Try for free!')).toBeHidden()
  })

  test('assign a user', async ({ page, api, projectName, createUser, accessGroup }) => {
    const fullName = `Panel${Math.random().toString(36).slice(2, 7)}`
    const artist = await createUser({
      fullName,
      licensed: true,
      accessGroups: { [projectName]: [accessGroup] },
    })
    const { task } = await setup(api, projectName)
    const { overview, panel } = await openTask(page, projectName)

    await panel.toggleAssignees(artist.name)

    await expect(panel.assigneeSelect).not.toContainText('Assign user')
    await expect(overview.cell('layout', 'assignees')).toContainText(fullName)
    await expect
      .poll(async () => (await api.getTask(projectName, task.id)).assignees)
      .toEqual([artist.name])
  })

  test('unassign a user', async ({ page, api, projectName, createUser, accessGroup }) => {
    const artist = await createUser({
      licensed: true,
      accessGroups: { [projectName]: [accessGroup] },
    })
    const { task } = await setup(api, projectName)
    await api.updateTask(projectName, task.id, { assignees: [artist.name] })
    const { overview, panel } = await openTask(page, projectName)
    await expect(overview.cell('layout', 'assignees')).toContainText(artist.name)

    await panel.toggleAssignees(artist.name)

    await expect(panel.assigneeSelect).toContainText('Assign user')
    await expect(overview.cell('layout', 'assignees')).not.toContainText(artist.name)
    await expect.poll(async () => (await api.getTask(projectName, task.id)).assignees).toEqual([])
  })

  test('edit the description', async ({ page, api, projectName }) => {
    const { task } = await setup(api, projectName)
    const { panel } = await openTask(page, projectName)
    await panel.openTab('details')

    await panel.editDescription('Block out the camera moves')

    await expect(panel.description).toContainText('Block out the camera moves')
    await expect
      .poll(async () => (await api.getTask(projectName, task.id)).attrib.description)
      .toBe('Block out the camera moves')
  })

  test('edit an attribute', async ({ page, api, projectName }) => {
    const { task } = await setup(api, projectName)
    const { panel } = await openTask(page, projectName)
    await panel.openTab('details')

    await panel.setAttribute('Start frame', '1009')

    await expect(panel.attribute('Start frame')).toHaveText('1009')
    await expect
      .poll(async () => {
        const { attrib, ownAttrib } = await api.getTask(projectName, task.id)
        return { frameStart: attrib.frameStart, own: ownAttrib.includes('frameStart') }
      })
      .toEqual({ frameStart: 1009, own: true })
  })

  test('a search still shows after opening another tab and coming back', async ({
    page,
    api,
    projectName,
  }) => {
    await setup(api, projectName)
    const { panel } = await openTask(page, projectName)
    await panel.openTab('details')
    const search = panel.root.getByPlaceholder('Search attributes and details...')
    await expect(search).toBeHidden()

    await panel.root.getByTestId('panel-tab-search-toggle').click()
    await search.fill('Start frame')
    await panel.openTab('feed')
    await expect(search).toBeHidden()
    await panel.openTab('details')

    await expect(search).toBeVisible()
    await expect(search).toHaveValue('Start frame')

    // emptying it leaves the bar open, and it can still be hidden
    await search.fill('')
    await expect(search).toBeVisible()
    await panel.root.getByTestId('panel-tab-search-toggle').click()
    await expect(search).toBeHidden()
  })

  test('add a tag when the project anatomy has no tags', async ({ page, api, projectName }) => {
    await api.patch(`/api/projects/${projectName}`, { tags: [] })
    const { task } = await setup(api, projectName)
    const { panel } = await openTask(page, projectName)
    await panel.openTab('details')

    await panel.attribute('Tags').click()
    const search = page.locator('.search').getByRole('textbox')
    await search.click()
    await expect(search).toBeFocused()
    await search.fill('adhoc_tag')
    // a new tag is created in the "Add tag" dialog, where it also gets a colour
    await search.press('Enter')
    await dialog(page, 'Add tag').getByRole('button', { name: 'Add' }).click()

    // the tags save when the dropdown closes. Escape would also close the panel, so click outside
    await panel.attribute('Name').click()
    await expect(panel.attribute('Tags')).toContainText('adhoc_tag')
    await expect
      .poll(async () => (await api.getTask(projectName, task.id)).tags)
      .toEqual(['adhoc_tag'])
  })

  test('search subtasks for all words of any comma separated part', async ({
    page,
    api,
    projectName,
  }) => {
    await requireAddon(api, 'planner')
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.createTask(projectName, {
      folderId: folder.id,
      name: 'layout',
      taskType: 'Layout',
      data: {
        subtasks: [
          { name: 'shadow', label: 'Shadow on the car' },
          { name: 'paint', label: 'Car paint too red' },
          { name: 'sky', label: 'Sky is flat' },
        ],
      },
    })
    // FLAG: opening Subtasks before the planner module has loaded shows the planner upsell and returns to the feed
    const plannerLoaded = page.waitForResponse((res) => res.url().includes('/SubtasksManager-'))
    const { panel } = await openTask(page, projectName)
    await plannerLoaded
    await panel.openTab('subtasks')
    await expect(panel.subtask('Sky is flat')).toBeVisible()

    await panel.searchSubtasks('car red, sky')

    await expect(panel.subtask('Shadow on the car')).toBeHidden()
    await expect(panel.subtask('Car paint too red')).toBeVisible()
    await expect(panel.subtask('Sky is flat')).toBeVisible()
  })

  test('set and clear the dates of a subtask in the calendar', async ({
    page,
    api,
    projectName,
  }) => {
    await requireAddon(api, 'planner')
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const task = await api.createTask(projectName, {
      folderId: folder.id,
      name: 'layout',
      taskType: 'Layout',
      data: { subtasks: [{ name: 'sky', label: 'Sky is flat' }] },
    })
    const savedDates = async () => {
      const [subtask] = (await api.getTask(projectName, task.id)).data.subtasks
      return [subtask.start_date ?? null, subtask.end_date ?? null]
    }
    const calendar = page.getByRole('dialog', { name: 'Choose dates' })
    // FLAG: opening Subtasks before the planner module has loaded shows the planner upsell and returns to the feed
    const plannerLoaded = page.waitForResponse((res) => res.url().includes('/SubtasksManager-'))
    const { panel } = await openTask(page, projectName)
    await plannerLoaded
    await panel.openTab('subtasks')
    const dates = panel.subtaskDates('Sky is flat')

    await dates.click()
    await clickCalendarDay(calendar, '2026-11-17')
    // one day is not a range yet
    await expect(calendar).toBeVisible()
    await clickCalendarDay(calendar, '2026-11-19')

    await expect(calendar).toBeHidden()
    await expect(dates).toHaveText(/Nov 17 - Nov 19/)
    await expect
      .poll(savedDates)
      .toEqual([
        expect.stringMatching(/^2026-11-17T00:00:00/),
        expect.stringMatching(/^2026-11-19T00:00:00/),
      ])

    // Escape closes only the calendar
    await dates.click()
    await page.keyboard.press('Escape')
    await expect(calendar).toBeHidden()
    await expect(dates).toHaveText(/Nov 17 - Nov 19/)

    await dates.click()
    await calendar.getByRole('button', { name: 'Clear dates' }).click()
    await expect(calendar).toBeHidden()
    await expect(dates).toHaveAccessibleName('Set dates')
    await expect.poll(savedDates).toEqual([null, null])
  })

  test('set and clear only the start or only the end date of a subtask', async ({
    page,
    api,
    projectName,
  }) => {
    await requireAddon(api, 'planner')
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const task = await api.createTask(projectName, {
      folderId: folder.id,
      name: 'layout',
      taskType: 'Layout',
      data: { subtasks: [{ name: 'sky', label: 'Sky is flat' }] },
    })
    const savedDays = async () => {
      const [subtask] = (await api.getTask(projectName, task.id)).data.subtasks
      return [subtask.start_date, subtask.end_date].map((date) => date?.slice(0, 10) ?? null)
    }
    const calendar = page.getByRole('dialog', { name: 'Choose dates' })
    const side = (name: string) => calendar.getByRole('button', { name: new RegExp(`^${name}`) })
    const plannerLoaded = page.waitForResponse((res) => res.url().includes('/SubtasksManager-'))
    const { panel } = await openTask(page, projectName)
    await plannerLoaded
    await panel.openTab('subtasks')
    const dates = panel.subtaskDates('Sky is flat')

    // only the start: closing the calendar keeps it
    await dates.click()
    await expect(side('Start')).toHaveAttribute('aria-pressed', 'true')
    await clickCalendarDay(calendar, '2026-11-17')
    await expect(side('End')).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Escape')
    await expect(dates).toHaveAccessibleName('Dates: Nov 17')
    await expect.poll(savedDays).toEqual(['2026-11-17', null])

    // only the end is missing, so the next click sets that one
    await dates.click()
    await clickCalendarDay(calendar, '2026-11-19')
    await expect(calendar).toBeHidden()
    await expect.poll(savedDays).toEqual(['2026-11-17', '2026-11-19'])

    // clear the start, the end stays
    await dates.click()
    await calendar.getByRole('button', { name: 'Clear start date' }).click()
    await page.keyboard.press('Escape')
    await expect(dates).toHaveAccessibleName('Dates: Nov 19')
    await expect.poll(savedDays).toEqual([null, '2026-11-19'])

    // only the end, from nothing
    await dates.click()
    await calendar.getByRole('button', { name: 'Clear dates' }).click()
    await expect.poll(savedDays).toEqual([null, null])
    await dates.click()
    await side('End').click()
    await clickCalendarDay(calendar, '2026-11-20')
    await expect(calendar).toBeHidden()
    await expect.poll(savedDays).toEqual([null, '2026-11-20'])
  })

  test('set the dates of a subtask in its table cell', async ({ page, api, projectName }) => {
    await requireAddon(api, 'planner')
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.createTask(projectName, {
      folderId: folder.id,
      name: 'layout',
      taskType: 'Layout',
      data: { subtasks: [{ name: 'sky', label: 'Sky is flat' }] },
    })
    await api.setWorkingViewColumns('overview', projectName, ['name', 'subtasks'])
    const plannerLoaded = page.waitForResponse((res) => res.url().includes('/SubtasksManager-'))
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')
    await plannerLoaded
    await overview.cell('layout', 'subtasks').dblclick()
    const popup = page.locator('.links-widget-popup')
    const calendar = page.getByRole('dialog', { name: 'Choose dates' })

    await popup.getByRole('button', { name: 'Set dates' }).click()
    await clickCalendarDay(calendar, '2026-11-17')
    await clickCalendarDay(calendar, '2026-11-19')

    // the clicks in the calendar don't close the subtasks
    await expect(popup.getByRole('button', { name: 'Dates: Nov 17 - Nov 19' })).toBeVisible()
  })
})
