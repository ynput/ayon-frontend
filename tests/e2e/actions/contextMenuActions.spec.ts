import type { Page } from '@playwright/test'
import { adminCredentials, dialog, menuItem, toast } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { DashboardTasksPage } from '../pages/DashboardTasksPage'
import { HierarchySlicer } from '../pages/HierarchySlicer'
import { OverviewPage } from '../pages/OverviewPage'
import { ProductsPage } from '../pages/ProductsPage'

// Web actions in the right-click menus. The action list and its execution are faked for the page
// only: the server's own actions depend on the addons in its bundle.
const action = {
  identifier: 'e2e.menu',
  label: 'Menu action',
  category: 'workflow',
  addonName: 'e2e',
  addonVersion: '1.0.0',
  variant: 'production',
  icon: { type: 'material-symbols', name: 'edit' },
}

const DONE = { type: 'simple', success: true, message: 'Action done' }

/** Answers the page's action requests; returns the contexts the action was run with. */
const fakeActions = async (page: Page, answer: (context: any) => object = () => DONE) => {
  const runs: any[] = []
  await page.route('**/api/actions/list?*', (route) =>
    route.fulfill({ json: { actions: [action] } }),
  )
  await page.route('**/api/actions/execute?*', (route) => {
    const context = route.request().postDataJSON()
    runs.push(context)
    return route.fulfill({ json: answer(context) })
  })
  return runs
}

const runFromMenu = async (page: Page, item = 'Actions') => {
  await menuItem(page, item).hover()
  await menuItem(page, action.label).click()
}

test.describe('web actions in right-click menus', () => {
  test('run on the selected tasks and on a folder of the overview and its slicer', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const tasks = [
      await api.createTask(projectName, { folderId: shot.id, name: 'comp' }),
      await api.createTask(projectName, { folderId: shot.id, name: 'light' }),
    ]
    const runs = await fakeActions(page)
    const overview = new OverviewPage(page)
    await overview.goto(projectName)

    await overview.nameCell('sh010').click({ button: 'right' })
    await runFromMenu(page)
    await expect(toast(page, 'Action done')).toBeVisible()
    await expect(menuItem(page, 'Actions')).toBeHidden()
    expect(runs.pop()).toMatchObject({
      projectName,
      entityType: 'folder',
      entityIds: [shot.id],
      entitySubtypes: ['Shot'],
    })

    await overview.expand('sh010')
    await overview.selectRow('comp')
    await overview.nameCell('light').click({ modifiers: ['ControlOrMeta'] })
    await overview.nameCell('light').click({ button: 'right' })
    await runFromMenu(page)
    await expect.poll(() => runs.length).toBe(1)
    const run = runs.pop()
    expect(run.entityType).toBe('task')
    expect(run.entityIds.sort()).toEqual(tasks.map(({ id }) => id).sort())

    await new HierarchySlicer(page).row('sh010').click({ button: 'right' })
    await runFromMenu(page)
    await expect.poll(() => runs.length).toBe(1)
    expect(runs.pop()).toMatchObject({ entityType: 'folder', entityIds: [shot.id] })
  })

  test('run on the right-clicked version in the products table and grid', async ({
    page,
    api,
    projectName,
  }) => {
    await api.setWorkingViewSettings('versions', projectName, {})
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
    const version = await api.createVersion(projectName, { productId: render.id, version: 1 })
    const runs = await fakeActions(page)
    const products = new ProductsPage(page)
    await products.goto(projectName)

    await products.cell('renderMain', 'name').click({ button: 'right' })
    await runFromMenu(page)
    await expect.poll(() => runs.length).toBe(1)
    expect(runs.pop()).toMatchObject({ entityType: 'version', entityIds: [version.id] })

    await page.getByRole('button', { name: 'grid_view', exact: true }).click()
    await page.locator(`[data-entity-id="${version.id}"] .entity-card`).click({ button: 'right' })
    await runFromMenu(page)
    await expect.poll(() => runs.length).toBe(1)
    expect(runs.pop()).toMatchObject({ entityType: 'version', entityIds: [version.id] })
  })

  test('a form of an action opened on a dashboard card outlives the menu', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const task = await api.createTask(projectName, {
      folderId: shot.id,
      name: 'comp',
      assignees: [adminCredentials().name],
    })
    const form = {
      type: 'form',
      success: true,
      payload: {
        title: 'Action form',
        submit_label: 'Run',
        fields: [{ type: 'text', name: 'code', label: 'Code', value: 'sh010' }],
      },
    }
    const runs = await fakeActions(page, ({ formData }) => (formData ? DONE : form))
    const dashboard = new DashboardTasksPage(page)
    await dashboard.goto()
    await dashboard.selectProject(projectName)

    await dashboard.card(task.id).click({ button: 'right' })
    await runFromMenu(page)
    const formDialog = dialog(page, 'Action form')
    await expect(formDialog).toBeVisible()
    await expect(menuItem(page, 'Actions')).toBeHidden()
    await formDialog.getByRole('button', { name: 'Run' }).click()

    await expect(toast(page, 'Action done')).toBeVisible()
    expect(runs.pop()).toMatchObject({
      projectName,
      entityType: 'task',
      entityIds: [task.id],
      formData: { code: 'sh010' },
    })
  })
})
