import { dialog } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { AyonApi } from '../support/api'
import { OverviewPage } from '../pages/OverviewPage'
import { holdFolderTasks } from '../support/holdFolderTasks'

const createShot = async (api: AyonApi, projectName: string, tasks: string[]) => {
  const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  const created = []
  for (const name of tasks) {
    created.push(
      await api.createTask(projectName, { folderId: folder.id, name, taskType: 'Generic' }),
    )
  }
  return { folder, tasks: created }
}

test.describe('overview cell editing', () => {
  test('change a task priority', async ({ page, api, projectName }) => {
    const { tasks } = await createShot(api, projectName, ['anim'])
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')

    await overview.setEnumCell('anim', 'attrib_priority', 'high')

    await expect(overview.cell('anim', 'attrib_priority')).toContainText('High')
    await expect
      .poll(async () => (await api.getTask(projectName, tasks[0].id)).attrib.priority)
      .toBe('high')
  })

  test('change the status of several selected tasks at once', async ({
    page,
    api,
    projectName,
  }) => {
    const { tasks } = await createShot(api, projectName, ['anim', 'comp', 'light', 'roto'])
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')

    await overview.clickCell('anim', 'status')
    await overview.clickCell('light', 'status', { shift: true })
    await expect(overview.cell('comp', 'status')).toHaveClass(/selected/)
    await overview.pickForSelectedCells('Approved')

    for (const name of ['anim', 'comp', 'light']) {
      await expect(overview.cell(name, 'status')).toContainText('Approved')
    }
    await expect(overview.cell('roto', 'status')).toContainText('Not ready')
    await expect
      .poll(async () =>
        Object.fromEntries(
          (await api.listTasks(projectName, tasks[0].folderId)).map((t) => [t.name, t.status]),
        ),
      )
      .toEqual({ anim: 'Approved', comp: 'Approved', light: 'Approved', roto: 'Not ready' })
  })

  test('undo and redo a status change', async ({ page, api, projectName }) => {
    const { tasks } = await createShot(api, projectName, ['anim'])
    const status = async () => (await api.getTask(projectName, tasks[0].id)).status
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')
    await overview.setEnumCell('anim', 'status', 'In progress')
    await expect.poll(status).toBe('In progress')

    await overview.undo()

    await expect(overview.cell('anim', 'status')).toContainText('Not ready')
    await expect.poll(status).toBe('Not ready')

    await overview.redo()

    await expect(overview.cell('anim', 'status')).toContainText('In progress')
    await expect.poll(status).toBe('In progress')
  })

  test('tasks inherit an attribute edited on their folder', async ({ page, api, projectName }) => {
    const { folder, tasks } = await createShot(api, projectName, ['anim'])
    await api.setWorkingViewColumns('overview', projectName, ['name', 'attrib_fps'])
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')
    await expect(overview.cell('anim', 'attrib_fps')).toHaveText('25')

    await overview.editTextCell('sh010', 'attrib_fps', '48')

    await expect(overview.cell('sh010', 'attrib_fps')).toHaveText('48')
    await expect(overview.cell('anim', 'attrib_fps')).toHaveText('48')
    await expect(overview.cell('anim', 'attrib_fps').locator('.inherited')).toBeVisible()
    await expect.poll(async () => (await api.getFolder(projectName, folder.id)).attrib.fps).toBe(48)
    await expect
      .poll(async () => {
        const { attrib, ownAttrib } = await api.getTask(projectName, tasks[0].id)
        return { fps: attrib.fps, own: ownAttrib.includes('fps') }
      })
      .toEqual({ fps: 48, own: false })
  })

  test('delete a task while another folder is loading', async ({ page, api, projectName }) => {
    const { folder, tasks } = await createShot(api, projectName, ['keep', 'remove'])
    const other = await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot' })
    await api.createTask(projectName, { folderId: other.id, name: 'light', taskType: 'Generic' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')
    await expect(overview.row('remove')).toBeVisible()
    const pending = await holdFolderTasks(page, other.id)
    await overview.expand('sh020')
    await pending.responseCaptured

    try {
      await overview.deleteRow('remove')

      await expect
        .poll(async () => (await api.listTasks(projectName, folder.id)).map((t) => t.id))
        .toEqual([tasks[0].id])
    } finally {
      pending.release()
    }

    await expect(overview.row('light')).toBeVisible()
    await expect(overview.row('remove')).toBeHidden()
    await expect(overview.row('keep')).toBeVisible()
  })
})

test.describe('overview tag and date cells', () => {
  test('add a tag to a task', async ({ page, api, projectName }) => {
    await api.patch(`/api/projects/${projectName}`, {
      tags: [
        { name: 'hero', color: '#ff2450' },
        { name: 'rush', color: '#5be1c6' },
      ],
    })
    const { tasks } = await createShot(api, projectName, ['anim'])
    await api.setWorkingViewColumns('overview', projectName, ['name', 'tags'])
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')

    await overview.setEnumCell('anim', 'tags', 'hero')
    await page.keyboard.press('Escape')
    await expect(page.locator('.options')).toBeHidden()

    await expect(overview.cell('anim', 'tags')).toContainText('hero')
    await expect
      .poll(async () => (await api.getTask(projectName, tasks[0].id)).tags)
      .toEqual(['hero'])
  })

  test('add a new tag to a task when the project anatomy has no tags', async ({
    page,
    api,
    projectName,
  }) => {
    await api.patch(`/api/projects/${projectName}`, { tags: [] })
    const { tasks } = await createShot(api, projectName, ['anim'])
    await api.setWorkingViewColumns('overview', projectName, ['name', 'tags'])
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')

    await overview.cell('anim', 'tags').dblclick()
    const search = page.locator('.search').getByRole('textbox')
    await search.click()
    await expect(search).toBeFocused()
    await search.fill('adhoc')
    // a new tag is created in the "Add tag" dialog, where it also gets a colour
    await search.press('Enter')
    await dialog(page, 'Add tag').getByRole('button', { name: 'Add' }).click()
    // the dropdown selects the new tag a moment after the dialog closes: Escape before that keeps the old tags
    await expect(page.locator('.options [data-value="adhoc"] .selected')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.options')).toBeHidden()

    await expect(overview.cell('anim', 'tags')).toContainText('adhoc')
    await expect
      .poll(async () => (await api.getTask(projectName, tasks[0].id)).tags)
      .toEqual(['adhoc'])
  })

  // closing the dropdown by clicking another cell must save to the edited task, wherever the click lands
  const closeTargets = [
    { name: 'the name of the same row', label: 'anim', columnId: 'name' },
    { name: 'an attribute of the same row', label: 'anim', columnId: 'attrib_fps' },
    { name: 'the name of another row', label: 'comp', columnId: 'name' },
    { name: 'the tags of another row', label: 'comp', columnId: 'tags' },
  ]
  for (const target of closeTargets) {
    test(`replace the tags of a task, closing by clicking ${target.name}`, async ({
      page,
      api,
      projectName,
    }) => {
      await api.patch(`/api/projects/${projectName}`, {
        tags: [
          { name: 'hero', color: '#ff2450' },
          { name: 'rush', color: '#5be1c6' },
        ],
      })
      const { tasks } = await createShot(api, projectName, ['anim', 'comp'])
      await api.patch(`/api/projects/${projectName}/tasks/${tasks[0].id}`, { tags: ['hero'] })
      await api.setWorkingViewColumns('overview', projectName, ['name', 'tags', 'attrib_fps'])
      const overview = new OverviewPage(page)
      await overview.goto(projectName)
      await overview.expand('sh010')
      await expect(overview.cell('anim', 'tags')).toContainText('hero')

      await overview.toggleEnumCellValues(
        'anim',
        'tags',
        ['rush', 'hero'],
        overview.cell(target.label, target.columnId),
      )

      await expect(overview.cell('anim', 'tags')).toContainText('rush')
      await expect(overview.cell('anim', 'tags')).not.toContainText('hero')
      await expect
        .poll(async () => (await api.getTask(projectName, tasks[0].id)).tags)
        .toEqual(['rush'])
      expect((await api.getTask(projectName, tasks[1].id)).tags).toEqual([])
    })
  }

  test('reassign a task', async ({ page, api, projectName, createUser, accessGroup }) => {
    const accessGroups = { [projectName]: [accessGroup] }
    const first = await createUser({ licensed: true, accessGroups })
    const second = await createUser({ licensed: true, accessGroups })
    const { tasks } = await createShot(api, projectName, ['anim'])
    await api.patch(`/api/projects/${projectName}/tasks/${tasks[0].id}`, {
      assignees: [first.name],
    })
    await api.setWorkingViewColumns('overview', projectName, ['name', 'assignees'])
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')
    await expect(overview.cell('anim', 'assignees')).toContainText(first.name)
    await expect(overview.cell('anim', 'assignees').locator('img.avatar')).toHaveAttribute(
      'src',
      `/api/users/${first.name}/avatar`,
    )

    await overview.toggleEnumCellValues('anim', 'assignees', [second.name, first.name])

    await expect(overview.cell('anim', 'assignees')).toContainText(second.name)
    await expect(overview.cell('anim', 'assignees')).not.toContainText(first.name)
    await expect
      .poll(async () => (await api.getTask(projectName, tasks[0].id)).assignees)
      .toEqual([second.name])
  })

  test('assignee options are alphabetical, selected first', async ({
    page,
    api,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const accessGroups = { [projectName]: [accessGroup] }
    const users: Record<string, string> = {}
    for (const fullName of ['Delta', 'alpha', 'Émile', 'Charlie', 'Bravo']) {
      users[fullName] = (await createUser({ licensed: true, accessGroups, fullName })).name
    }
    const { tasks } = await createShot(api, projectName, ['anim'])
    await api.patch(`/api/projects/${projectName}/tasks/${tasks[0].id}`, {
      assignees: [users.Delta, users.alpha, users.Charlie],
    })
    await api.setWorkingViewColumns('overview', projectName, ['name', 'assignees'])
    // the server may already sort users: reverse them so the table has to sort itself
    await page.route('**/api/enum/users?*', async (route) => {
      const response = await route.fetch()
      await route.fulfill({ response, json: (await response.json()).reverse() })
    })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')

    await overview.cell('anim', 'assignees').dblclick()
    const options = page.locator('.options [data-value]')
    await expect(options.first()).toBeVisible()

    const ours = new Set(Object.values(users))
    await expect
      .poll(async () =>
        (
          await options.evaluateAll((els) =>
            els.map((el) => (el as HTMLElement).dataset.value ?? ''),
          )
        ).filter((name) => ours.has(name)),
      )
      .toEqual(['alpha', 'Charlie', 'Delta', 'Bravo', 'Émile'].map((fullName) => users[fullName]))
  })

  test('set a date attribute', async ({ page, api, projectName }) => {
    const { tasks } = await createShot(api, projectName, ['anim'])
    await api.setWorkingViewColumns('overview', projectName, ['name', 'attrib_startDate'])
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')

    const cell = overview.cell('anim', 'attrib_startDate')
    const startDate = async () =>
      Date.parse((await api.getTask(projectName, tasks[0].id)).attrib.startDate)
    // Escape and a click elsewhere close the calendar and keep the date
    await cell.dblclick()
    await expect(overview.dateCalendar).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(overview.dateCalendar).toBeHidden()
    await cell.dblclick()
    await expect(overview.dateCalendar).toBeVisible()
    await overview.nameCell('anim').click()
    await expect(overview.dateCalendar).toBeHidden()
    await expect(cell).toHaveText('')

    await overview.setDateCell('anim', 'attrib_startDate', '2026-11-15')
    await expect(cell).toHaveText('15 Nov 2026')
    // the keyboard goes on from the cell
    await expect(cell).toBeFocused()

    // a date typed in the cell; one not understood, or none, stays to be fixed
    await cell.dblclick()
    const input = cell.locator('input')
    await expect(input).toBeFocused()
    await expect(input).toHaveValue('15 Nov 2026')
    await page.keyboard.type('nope')
    await page.keyboard.press('Enter')
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    // a date can't be cleared here
    await input.fill('')
    await page.keyboard.press('Enter')
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    // ArrowDown goes into the calendar on the day typed, Enter picks it
    await input.fill('16/11/2026')
    await page.keyboard.press('ArrowDown')
    const keyboardDay = overview.dateCalendar.locator('.react-datepicker__day[tabindex="0"]')
    await expect(keyboardDay).toBeFocused()
    await expect(keyboardDay).toHaveText('16')
    await page.keyboard.press('Enter')
    await expect(overview.dateCalendar).toBeHidden()
    await expect(cell).toHaveText('16 Nov 2026')
    // the server can store two saves on the way at once in either order
    await expect.poll(startDate).toBe(Date.parse('2026-11-16T00:00:00Z'))

    await cell.dblclick()
    await input.fill('18/11/2026')
    await page.keyboard.press('Enter')
    await expect(overview.dateCalendar).toBeHidden()
    await expect(cell).toHaveText('18 Nov 2026')
    await expect.poll(startDate).toBe(Date.parse('2026-11-18T00:00:00Z'))
  })
})

test.describe('overview description cell', () => {
  const editDescription = async (overview: OverviewPage, label: string, text: string) => {
    await overview.cell(label, 'attrib_description').dblclick()
    const editor = overview.page.locator('.links-widget-popup [contenteditable="true"]')
    await expect(editor).toBeFocused()
    await overview.page.keyboard.type(text)
    return editor
  }

  test('clicking away saves the description, Escape discards it', async ({
    page,
    api,
    projectName,
  }) => {
    const { tasks } = await createShot(api, projectName, ['anim', 'comp'])
    await api.setWorkingViewColumns('overview', projectName, [
      'name',
      'status',
      'attrib_description',
    ])
    const description = async (index: number) =>
      (await api.getTask(projectName, tasks[index].id)).attrib.description ?? ''
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')

    const editor = await editDescription(overview, 'anim', 'Saved on click away')
    await overview.cell('comp', 'name').click()

    await expect(editor).toBeHidden()
    await expect(overview.cell('anim', 'attrib_description')).toContainText('Saved on click away')
    await expect.poll(() => description(0)).toBe('Saved on click away')

    // a click that opens another cell's editor saves too
    await editDescription(overview, 'comp', 'Saved on opening a status')
    await overview.cell('anim', 'status').locator('.edit-trigger').click()

    await expect(page.locator('.options')).toBeVisible()
    await expect.poll(() => description(1)).toBe('Saved on opening a status')
    await page.keyboard.press('Escape')
    await expect(page.locator('.options')).toBeHidden()

    await editDescription(overview, 'comp', ' discarded')
    await page.keyboard.press('Escape')

    await expect(editor).toBeHidden()
    await expect(overview.cell('comp', 'attrib_description')).not.toContainText('discarded')
    await expect.poll(() => description(1)).toBe('Saved on opening a status')
  })
})
