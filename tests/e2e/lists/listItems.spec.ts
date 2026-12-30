import { Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { DetailsPanel } from '../pages/DetailsPanel'
import { addToList, ListsPage } from '../pages/ListsPage'
import { OverviewPage } from '../pages/OverviewPage'
import { ProductsPage } from '../pages/ProductsPage'
import { dialog, menuItem, toast } from '@ynput/ayon-e2e'
import { AyonApi } from '../support/api'
import { answerConfirm, expectConfirm, recordChanges } from '../support/confirm'
import { readBreakdown, readMainCount } from '../support/summary'

const seedTaskList = async (api: AyonApi, projectName: string) => {
  const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  const tasks = []
  for (const [name, taskType] of [
    ['comp', 'Compositing'],
    ['anim', 'Animation'],
    ['light', 'Lighting'],
  ]) {
    tasks.push(await api.createTask(projectName, { folderId: shot.id, name, taskType }))
  }
  const listId = await api.createEntityList(projectName, { label: 'Client picks' })
  for (const task of tasks) await api.addEntityListItem(projectName, listId, task.id)
  const [comp, anim, light] = tasks
  return { listId, comp, anim, light }
}

const seedVersions = async (api: AyonApi, projectName: string) => {
  const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  const product = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
  const v1 = await api.createVersion(projectName, { productId: product.id, version: 1 })
  const v2 = await api.createVersion(projectName, { productId: product.id, version: 2 })
  return { shot, v1, v2 }
}

type VersionRow = { folderId: string; productId: string; versionId: string }

// a version list with an Approved render in sh010 and a Not ready plate in sh020, both In progress
const seedVersionRows = async (api: AyonApi, projectName: string, columns: string[]) => {
  const listId = await api.createEntityList(projectName, {
    label: 'Dailies',
    entityType: 'version',
  })
  const rows: Record<string, VersionRow> = {}
  for (const [name, productType, status] of [
    ['sh010', 'render', 'Approved'],
    ['sh020', 'plate', 'Not ready'],
  ]) {
    const folder = await api.createFolder(projectName, {
      name,
      folderType: 'Shot',
      status: 'In progress',
    })
    const product = await api.createProduct(projectName, {
      folderId: folder.id,
      name: `${productType}_${name}`,
      productType,
    })
    const version = await api.createVersion(projectName, { productId: product.id, status })
    await api.addEntityListItem(projectName, listId, version.id)
    rows[name] = { folderId: folder.id, productId: product.id, versionId: version.id }
  }
  await api.setWorkingViewColumns('lists', projectName, columns)
  return rows
}

const openVersionRows = async (page: Page, projectName: string) => {
  const lists = new ListsPage(page)
  await lists.goto(projectName)
  await lists.openList('Dailies')
  await expect(lists.itemCell('render_sh010', 'status')).toContainText('Approved')
  await expect(lists.itemCell('plate_sh020', 'status')).toContainText('Not ready')
  return lists
}

const versionStatus = async (api: AyonApi, projectName: string, row: VersionRow) =>
  (await api.getVersion(projectName, row.versionId)).status

const folderStatus = async (api: AyonApi, projectName: string, row: VersionRow) =>
  (await api.getFolder(projectName, row.folderId)).status

const copyItemRange = async (
  lists: ListsPage,
  label: string,
  from: string,
  to: string,
  copied: RegExp,
) => {
  await lists.selectItemRange(label, from, to)
  await lists.page.keyboard.press('ControlOrMeta+c')
  await expect.poll(() => lists.page.evaluate(() => navigator.clipboard.readText())).toMatch(copied)
}

// waits for the outcome of the paste: the pasted Approved status, or a toast
const pasteItemRange = async (lists: ListsPage, label: string, from: string, to: string) => {
  await lists.selectItemRange(label, from, to)
  await lists.page.keyboard.press('ControlOrMeta+v')
  const pasted = lists.itemCell(label, 'status').filter({ hasText: 'Approved' })
  await expect(pasted.or(lists.page.locator('.Toastify__toast')).first()).toBeVisible()
}

test.describe('list items', () => {
  test('reorder items by drag and drop', async ({ page, api, projectName }) => {
    const { listId, comp, anim, light } = await seedTaskList(api, projectName)
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.openList('Client picks')
    await expect(lists.itemNameCells()).toHaveText([/comp$/, /anim$/, /light$/])

    await lists.dragItem('light', 'comp')

    await expect(lists.itemNameCells()).toHaveText([/light$/, /comp$/, /anim$/])
    await expect
      .poll(async () => (await api.getEntityList(projectName, listId)).items.map((i) => i.entityId))
      .toEqual([light.id, comp.id, anim.id])
  })

  test('removing items asks first, from the menu and the toolbar', async ({
    page,
    api,
    projectName,
  }) => {
    const { listId, comp, anim, light } = await seedTaskList(api, projectName)
    const listed = async () =>
      (await api.getEntityList(projectName, listId)).items.map((i) => i.entityId)
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.openList('Client picks')
    const changes = recordChanges(page, new RegExp(`/lists/${listId}/items`))

    await lists.askRemoveItem('anim')
    await expectConfirm(page, {
      header: /remove 1 item from list$/,
      cancel: 'Cancel',
      confirm: 'Remove',
    })
    await answerConfirm(page, 'Cancel')
    await expect(lists.itemNameCells()).toHaveText([/comp$/, /anim$/, /light$/])
    // the item is still selected, so the toolbar's button acts on it and on one more
    await expect(lists.itemNameCell('anim')).toHaveClass(/selected/)
    await lists.itemNameCell('light').click({ modifiers: ['Shift'] })
    await lists.removeItemsButton.click()
    await expectConfirm(page, {
      header: /remove 2 items from list$/,
      cancel: 'Cancel',
      confirm: 'Remove',
    })
    await answerConfirm(page, 'Escape')
    expect(await listed()).toEqual([comp.id, anim.id, light.id])
    expect(changes).toEqual([])

    await lists.removeItemsButton.click()
    await answerConfirm(page, 'Remove')

    await expect(toast(page, 'Deleted 2 items from list')).toBeVisible()
    await expect(lists.itemNameCells()).toHaveText([/comp$/])
    await expect.poll(listed).toEqual([comp.id])
    expect(changes).toHaveLength(1)
  })

  test('undo removing an item', async ({ page, api, projectName }) => {
    const { listId, comp, anim, light } = await seedTaskList(api, projectName)
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.openList('Client picks')
    await lists.removeItem('anim')
    await expect(lists.itemNameCell('anim')).toBeHidden()
    await expect
      .poll(async () => (await api.getEntityList(projectName, listId)).items.length)
      .toBe(2)

    // FLAG: icon-only button ("undo") in the items toolbar
    await page.getByRole('button', { name: 'undo', exact: true }).click()

    await expect(lists.itemNameCell('anim')).toBeVisible()
    await expect
      .poll(async () =>
        (await api.getEntityList(projectName, listId)).items.map((i) => i.entityId).sort(),
      )
      .toEqual([comp.id, anim.id, light.id].sort())
  })

  // FLAG (app bug): undo puts a removed item back at the end of the list instead of its old place
  // fixed in ynput/ayon-backend#1171 (backend only), switch back to test() once it is merged
  test.fixme('undo puts a removed item back in its place', async ({ page, api, projectName }) => {
    const { listId, comp, anim, light } = await seedTaskList(api, projectName)
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.openList('Client picks')
    await lists.removeItem('comp')
    await expect(lists.itemNameCell('comp')).toBeHidden()

    // FLAG: icon-only button ("undo") in the items toolbar
    await page.getByRole('button', { name: 'undo', exact: true }).click()

    await expect(lists.itemNameCells()).toHaveText([/comp$/, /anim$/, /light$/])
    await expect
      .poll(async () => (await api.getEntityList(projectName, listId)).items.map((i) => i.entityId))
      .toEqual([comp.id, anim.id, light.id])
  })

  test('set the status of several items at once', async ({ page, api, projectName }) => {
    const { comp, anim, light } = await seedTaskList(api, projectName)
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.openList('Client picks')
    await expect(lists.itemCell('comp', 'status')).toContainText('Not ready')

    await lists.clickItemCell('comp', 'status')
    await lists.clickItemCell('anim', 'status', { shift: true })
    await lists.pickForSelectedCells('In progress')

    await expect(lists.itemCell('comp', 'status')).toContainText('In progress')
    await expect(lists.itemCell('anim', 'status')).toContainText('In progress')
    await expect(lists.itemCell('light', 'status')).toContainText('Not ready')
    await expect
      .poll(async () =>
        Promise.all(
          [comp, anim, light].map(async (t) => (await api.getTask(projectName, t.id)).status),
        ),
      )
      .toEqual(['In progress', 'In progress', 'Not ready'])
  })

  test('an attribute edited in the details panel shows in the table', async ({
    page,
    api,
    projectName,
  }) => {
    const { anim } = await seedTaskList(api, projectName)
    await api.setWorkingViewColumns('lists', projectName, ['name', 'attrib_fps'])
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.openList('Client picks')
    await expect(lists.itemCell('anim', 'attrib_fps')).toHaveText('25')

    await lists.itemNameCell('anim').dblclick()
    const panel = new DetailsPanel(page)
    await panel.expectOpenFor('anim')
    await panel.openTab('details')
    await panel.setAttribute('FPS', '48')

    await expect(lists.itemCell('anim', 'attrib_fps')).toHaveText('48')
    await expect(lists.itemCell('comp', 'attrib_fps')).toHaveText('25')
    await expect.poll(async () => (await api.getTask(projectName, anim.id)).attrib.fps).toBe(48)
  })

  test('a hidden attribute column shown later is filled in for the loaded items', async ({
    page,
    api,
    projectName,
  }) => {
    // the items load only the attributes of the shown columns
    const { comp, anim } = await seedTaskList(api, projectName)
    await api.updateTask(projectName, comp.id, { attrib: { frameStart: 1101 } })
    await api.updateTask(projectName, anim.id, { attrib: { frameStart: 1201 } })
    // hidden, but next to the name: the table only renders the columns in view
    await api.setWorkingViewSettings('lists', projectName, {
      columns: [
        { name: 'name', visible: true },
        { name: 'attrib_frameStart', visible: false },
      ],
    })
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.openList('Client picks')
    await expect(lists.itemNameCells()).toHaveCount(3)
    await expect(lists.itemColumnHeader('attrib_frameStart')).toBeHidden()

    await lists.showItemColumn('Start frame', 'Task attributes')

    await expect(lists.itemCell('comp', 'attrib_frameStart')).toHaveText('1101')
    await expect(lists.itemCell('anim', 'attrib_frameStart')).toHaveText('1201')
  })

  test('add versions to a version list from the products page', async ({
    page,
    api,
    projectName,
  }) => {
    const { v1, v2 } = await seedVersions(api, projectName)
    await api.createEntityList(projectName, { label: 'Dailies versions', entityType: 'version' })
    const products = new ProductsPage(page)
    await products.goto(projectName)

    await products.cell('renderMain - v001', 'name').click()
    await products.cell('renderMain - v002', 'name').click({ modifiers: ['Shift'] })
    await products.cell('renderMain - v002', 'name').click({ button: 'right' })
    await menuItem(page, 'Add to list').click()
    await addToList(page, 'Dailies versions')

    await expect
      .poll(async () => (await api.listEntityLists(projectName))[0].entityIds.sort())
      .toEqual([v1.id, v2.id].sort())
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.openList('Dailies versions')
    await expect(lists.itemNameCell('v001')).toBeVisible()
    await expect(lists.itemNameCell('v002')).toBeVisible()
  })

  test('versions can only be added to version lists', async ({ page, api, projectName }) => {
    await seedVersions(api, projectName)
    await api.createEntityList(projectName, { label: 'Shot tasks', entityType: 'task' })
    const products = new ProductsPage(page)
    await products.goto(projectName)

    await products.cell('renderMain - v001', 'name').click({ button: 'right' })
    await menuItem(page, 'Add to list (v001)').click()

    const addDialog = dialog(page, 'Add to list')
    await expect(addDialog).toBeVisible()
    const taskList = addDialog.getByRole('row').filter({ hasText: 'Shot tasks' })
    await expect(taskList).toContainText('This list only accepts task items')
    await taskList.click()
    await expect(addDialog.getByRole('button', { name: 'Add to list' })).toBeDisabled()
    expect((await api.listEntityLists(projectName))[0].entityIds).toEqual([])
  })

  test('add a folder to a folder list from the overview', async ({ page, api, projectName }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot' })
    await api.createEntityList(projectName, { label: 'Hero shots', entityType: 'folder' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)

    await overview.selectRow('sh010')
    await overview.nameCell('sh010').click({ button: 'right' })
    await menuItem(page, 'Add to list').click()
    await addToList(page, 'Hero shots')

    await expect
      .poll(async () => (await api.listEntityLists(projectName))[0].entityIds)
      .toEqual([shot.id])
  })
  test('searching for several terms lists the items matching any of them', async ({
    page,
    api,
    projectName,
  }) => {
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const listId = await api.createEntityList(projectName, { label: 'Dailies' })
    for (const [name, taskType] of [
      ['anim', 'Animation'],
      ['comp', 'Compositing'],
      ['fx', 'FX'],
    ]) {
      const task = await api.createTask(projectName, { folderId: folder.id, name, taskType })
      await api.addEntityListItem(projectName, listId, task.id)
    }
    // one search chip with two values, as the search bar saves "anim, comp"
    await api.setWorkingViewSettings('lists', projectName, {
      filter: {
        operator: 'and',
        conditions: [
          {
            operator: 'or',
            conditions: [
              { key: '--search--', value: 'anim', operator: 'like' },
              { key: '--search--', value: 'comp', operator: 'like' },
            ],
          },
        ],
      },
    })
    const lists = new ListsPage(page)
    await lists.goto(projectName)

    await lists.openList('Dailies')

    await expect(lists.itemNameCells()).toHaveText([/anim$/, /comp$/])
  })

  test('version list keeps its status summary with the product type summary on', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const listId = await api.createEntityList(projectName, {
      label: 'Dailies',
      entityType: 'version',
    })
    for (const [name, productType, status] of [
      ['renderMain', 'render', 'Approved'],
      ['renderAlt', 'render', 'Not ready'],
      ['modelMain', 'model', 'Not ready'],
      ['plateMain', 'plate', 'Not ready'],
    ]) {
      const product = await api.createProduct(projectName, {
        folderId: shot.id,
        name,
        productType,
      })
      const version = await api.createVersion(projectName, { productId: product.id, status })
      await api.addEntityListItem(projectName, listId, version.id)
    }
    await api.setWorkingViewSettings('lists', projectName, {
      columns: [
        { name: 'name', visible: true, summary: 'breakdown', summaryScope: 'all' },
        { name: 'product_subType', visible: true, summary: 'values', summaryScope: 'all' },
        { name: 'status', visible: true, summary: 'values', summaryScope: 'all' },
      ],
    })
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.openList('Dailies')

    await expect.poll(() => readMainCount(lists.itemsTable)).toEqual({ version: 4 })
    const status = await readBreakdown(lists.itemsTable, 'status')
    await expect(status).toContainText(/Approved\s*1/)
    await expect(status).toContainText(/Not ready\s*3/)
  })

  test('paste cells of a version row with its folder status onto another row', async ({
    page,
    context,
    api,
    projectName,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const rows = await seedVersionRows(api, projectName, ['name', 'status', 'folder_status'])
    const lists = await openVersionRows(page, projectName)
    const toasts = page.locator('.Toastify__toast')

    // from the version's status to its folder's status, which list rows don't load: the last cell
    // is empty (the version's tags are in between)
    await copyItemRange(lists, 'render_sh010', 'status', 'folder_status', /^Approved\t(.*\t)?\n?$/)
    await pasteItemRange(lists, 'plate_sh020', 'status', 'folder_status')
    expect(await toasts.allInnerTexts()).toEqual([])
    await expect(lists.itemCell('plate_sh020', 'status')).toContainText('Approved')
    await expect.poll(() => versionStatus(api, projectName, rows.sh020)).toBe('Approved')
    // both folders are In progress, so the folder keeps it whether its status is pasted or skipped
    await expect.poll(() => folderStatus(api, projectName, rows.sh020)).toBe('In progress')
    expect(await toasts.allInnerTexts()).toEqual([])
  })

  test('pasting a version row keeps the folder tags the list does not load', async ({
    page,
    context,
    api,
    projectName,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const rows = await seedVersionRows(api, projectName, ['name', 'status', 'folder_tags'])
    // both folders have the same tags, so they are kept whether the paste skips or writes them
    for (const row of [rows.sh010, rows.sh020])
      await api.updateFolder(projectName, row.folderId, { tags: ['keep'] })
    const folderTags = async () => (await api.getFolder(projectName, rows.sh020.folderId)).tags
    const lists = await openVersionRows(page, projectName)
    const toasts = page.locator('.Toastify__toast')

    await copyItemRange(lists, 'render_sh010', 'status', 'folder_tags', /^Approved\t/)
    await pasteItemRange(lists, 'plate_sh020', 'status', 'folder_tags')
    expect(await toasts.allInnerTexts()).toEqual([])
    // the version and its folder are updated in one request: once the status is in, so are the tags
    await expect.poll(() => versionStatus(api, projectName, rows.sh020)).toBe('Approved')
    expect(await folderTags()).toEqual(['keep'])
    expect(await toasts.allInnerTexts()).toEqual([])
  })
})
