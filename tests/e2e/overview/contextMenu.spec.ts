import { menuItem } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { DetailsPanel } from '../pages/DetailsPanel'
import { OverviewPage } from '../pages/OverviewPage'
import { holdFolderTasks } from '../support/holdFolderTasks'

// Root folders come in no fixed order: the branch's rows in order, with the other root folder before
// or after them
const expectBranchRows = (overview: OverviewPage, branch: string[], otherRoot: string) =>
  expect
    .poll(async () => {
      const cells = await overview.nameCells().allTextContents()
      const shows = (names: string[]) =>
        names.length === cells.length && names.every((name, i) => cells[i].trim().endsWith(name))
      return shows([...branch, otherRoot]) || shows([otherRoot, ...branch]) || cells
    })
    .toBe(true)

test.describe('overview context menu', () => {
  test('create a child folder from a folder row', async ({ page, api, projectName }) => {
    const parent = await api.createFolder(projectName, { name: 'sq010', folderType: 'Sequence' })
    await api.createFolder(projectName, { name: 'assets' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)

    await overview.rowMenu('sq010', 'Create folder')
    await overview.submitCreateDialog('folder', { label: 'sh010', type: 'Shot' })

    await expect(overview.row('sh010')).toBeVisible()
    await expect
      .poll(async () => (await api.listFolders(projectName)).find((f) => f.name === 'sh010'))
      .toMatchObject({ parentId: parent.id, folderType: 'Shot' })
  })

  test('create a root folder from a child folder row', async ({ page, api, projectName }) => {
    const parent = await api.createFolder(projectName, { name: 'sq010', folderType: 'Sequence' })
    await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot', parentId: parent.id })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sq010')

    await overview.rowMenu('sh010', 'Create root folder')
    await overview.submitCreateDialog('folder', { label: 'library', type: 'Library' })

    await expect(overview.row('library')).toBeVisible()
    await expect
      .poll(async () => (await api.listFolders(projectName)).find((f) => f.name === 'library'))
      .toMatchObject({ parentId: null, folderType: 'Library' })
  })

  test('create a task from a folder row', async ({ page, api, projectName }) => {
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)

    await overview.rowMenu('sh010', 'Create task')
    await overview.submitCreateDialog('task', { label: 'layout', type: 'Layout' })

    await overview.expand('sh010')
    await expect(overview.row('layout')).toBeVisible()
    await expect
      .poll(async () =>
        (await api.listTasks(projectName, folder.id)).map((t) => [t.name, t.taskType]),
      )
      .toEqual([['layout', 'Layout']])
  })

  test('create a task next to an existing task', async ({ page, api, projectName }) => {
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.createTask(projectName, { folderId: folder.id, name: 'anim', taskType: 'Animation' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')

    await overview.rowMenu('anim', 'Create task')
    await overview.submitCreateDialog('task', { label: 'lighting', type: 'Lighting' })

    await expect(overview.row('lighting')).toBeVisible()
    await expect
      .poll(async () => (await api.listTasks(projectName, folder.id)).map((t) => t.name).sort())
      .toEqual(['anim', 'lighting'])
  })

  test('move a folder into another folder', async ({ page, api, projectName }) => {
    const target = await api.createFolder(projectName, { name: 'sq020', folderType: 'Sequence' })
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)

    await overview.rowMenu('sh010', 'Move')
    await overview.moveTo('sq020')

    await expect(overview.nameCells()).toHaveText([/sq020$/, /sh010$/])
    await expect
      .poll(async () => (await api.getFolder(projectName, shot.id)).parentId)
      .toBe(target.id)
  })

  test('move a task while its destination folder is loading', async ({
    page,
    api,
    projectName,
  }) => {
    const source = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const target = await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot' })
    const task = await api.createTask(projectName, {
      folderId: source.id,
      name: 'comp',
      taskType: 'Compositing',
    })
    await api.createTask(projectName, { folderId: target.id, name: 'light', taskType: 'Generic' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')
    await expect(overview.row('comp')).toBeVisible()
    const pending = await holdFolderTasks(page, target.id)
    await overview.expand('sh020')
    await pending.responseCaptured

    try {
      await overview.rowMenu('comp', 'Move')
      await overview.moveTo('sh020')

      await expect
        .poll(async () => (await api.getTask(projectName, task.id)).folderId)
        .toBe(target.id)
    } finally {
      pending.release()
    }

    await expect(overview.row('light')).toBeVisible()
    await expectBranchRows(overview, ['sh020', 'comp', 'light'], 'sh010')
  })

  test('find the target folder by searching for all words of any comma separated part', async ({
    page,
    api,
    projectName,
  }) => {
    const sq010 = await api.createFolder(projectName, { name: 'sq010', folderType: 'Sequence' })
    const sq020 = await api.createFolder(projectName, { name: 'sq020', folderType: 'Sequence' })
    await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot', parentId: sq010.id })
    const sh020 = await api.createFolder(projectName, {
      name: 'sh020',
      folderType: 'Shot',
      parentId: sq010.id,
    })
    await api.createFolder(projectName, { name: 'sh030', folderType: 'Shot', parentId: sq020.id })
    const source = await api.createFolder(projectName, { name: 'sh040', folderType: 'Shot' })
    const task = await api.createTask(projectName, {
      folderId: source.id,
      name: 'comp',
      taskType: 'Compositing',
    })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh040')
    await overview.rowMenu('comp', 'Move')

    await overview.searchMoveDialog('sq010 sh020, sh030')

    const picker = overview.moveDialog()
    await expect(picker.getByText('sh010', { exact: true })).toBeHidden()
    await expect(picker.getByText('sh020', { exact: true })).toBeVisible()
    await expect(picker.getByText('sh030', { exact: true })).toBeVisible()
    await overview.moveTo('sh020')
    await expect.poll(async () => (await api.getTask(projectName, task.id)).folderId).toBe(sh020.id)
  })

  test('expand children opens the whole branch', async ({ page, api, projectName }) => {
    const sequence = await api.createFolder(projectName, { name: 'sq010', folderType: 'Sequence' })
    const shot = await api.createFolder(projectName, {
      name: 'sh010',
      folderType: 'Shot',
      parentId: sequence.id,
    })
    await api.createTask(projectName, { folderId: shot.id, name: 'anim', taskType: 'Animation' })
    await api.createFolder(projectName, { name: 'assets' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await expect(overview.row('sh010')).toBeHidden()

    await overview.rowMenu('sq010', 'Expand children')

    await expectBranchRows(overview, ['sq010', 'sh010', 'anim'], 'assets')

    await overview.rowMenu('sq010', 'Collapse children')

    await expectBranchRows(overview, ['sq010'], 'assets')
  })

  test('rename a task from its row', async ({ page, api, projectName }) => {
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const task = await api.createTask(projectName, {
      folderId: folder.id,
      name: 'anim',
      taskType: 'Animation',
    })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')

    await overview.rowMenu('anim', 'Rename')
    const input = page.getByPlaceholder('Task label...')
    await expect(input).toBeFocused()
    await input.fill('Blocking')
    await input.press('Enter')

    await expect(overview.row('Blocking')).toBeVisible()
    await expect
      .poll(async () => {
        const { name, label } = await api.getTask(projectName, task.id)
        return { name, label }
      })
      .toEqual({ name: 'blocking', label: 'Blocking' })
  })

  test('show details opens the details panel', async ({ page, api, projectName }) => {
    await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)

    await overview.rowMenu('sh020', 'Show details')

    await new DetailsPanel(page).expectOpenFor('sh020')
  })

  test('a right-click before the menu has loaded opens it at the pointer', async ({
    page,
    api,
    projectName,
  }) => {
    await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    let load = () => {}
    const loaded = new Promise<void>((resolve) => (load = resolve))
    await page.route(/GlobalContextMenuPopup/, async (route) => {
      await loaded
      await route.continue()
    })
    const requested = page.waitForRequest(/GlobalContextMenuPopup/)
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    const cell = (await overview.nameCell('sh010').boundingBox())!

    await overview.nameCell('sh010').click({ button: 'right', position: { x: 60, y: 10 } })
    await requested
    await expect(menuItem(page, 'Show details')).toBeHidden()
    load()

    await expect(menuItem(page, 'Show details')).toBeVisible()
    const firstItem = (await page.getByRole('menuitem').first().boundingBox())!
    expect(Math.abs(firstItem.x - (cell.x + 60))).toBeLessThan(20)
    expect(Math.abs(firstItem.y - (cell.y + 10))).toBeLessThan(20)
  })

  test('a right-click dismissed before the menu has loaded does not open it', async ({
    page,
    api,
    projectName,
  }) => {
    await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    let load = () => {}
    const loaded = new Promise<void>((resolve) => (load = resolve))
    await page.route(/GlobalContextMenuPopup/, async (route) => {
      await loaded
      await route.continue()
    })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    const cell = overview.nameCell('sh010')
    const target = page.locator('[data-context-menu-target]')

    await cell.click({ button: 'right' })
    await expect(target).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(target).toHaveCount(0)

    await cell.click({ button: 'right' })
    await expect(target).toHaveCount(1)
    await cell.click()
    await expect(target).toHaveCount(0)

    const response = page.waitForResponse(/GlobalContextMenuPopup/)
    load()
    await (await response).finished()
    // the menu is there for the next right-click, and only then
    await page.waitForTimeout(500)
    await expect(page.getByRole('menuitem')).toHaveCount(0)
    await cell.click({ button: 'right' })
    await expect(menuItem(page, 'Show details')).toBeVisible()
  })
})
