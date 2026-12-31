import type { Page } from '@playwright/test'
import { adminCredentials, dialog, menuItem, toast } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { DashboardTasksPage } from '../pages/DashboardTasksPage'
import { DetailsPanel } from '../pages/DetailsPanel'
import { HierarchySlicer } from '../pages/HierarchySlicer'
import { ListsPage } from '../pages/ListsPage'
import { OverviewPage } from '../pages/OverviewPage'
import { MEDIA } from '../media'
import { ProductsPage } from '../pages/ProductsPage'
import { seedReviewVersions } from '../review/seed'
import { requireAddon } from '../support/addons'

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

// the Review addon's actions are left out of menus that have a "Review" item
const reviewAction = {
  ...action,
  identifier: 'review-create-session-from-folders',
  label: 'Review action',
  addonName: 'review',
}

// opens a task in an application: under "Open with"
const nukeAction = {
  ...action,
  identifier: 'application.launch.nuke/16-0',
  label: '16.0',
  groupLabel: 'Nuke',
  category: 'Applications',
  addonName: 'applications',
}

const DONE = { type: 'simple', success: true, message: 'Action done' }

/** Answers the page's action requests; returns the contexts the action was run with. */
const fakeActions = async (
  page: Page,
  answer: (context: any) => object = () => DONE,
  extraActions: object[] = [],
) => {
  const runs: any[] = []
  await page.route('**/api/actions/list?*', (route) =>
    route.fulfill({ json: { actions: [action, reviewAction, ...extraActions] } }),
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

/** The labels in the open menu's section that has "Actions"; closes the menu. */
const actionsSection = async (page: Page) => {
  await expect(menuItem(page, 'Actions')).toBeVisible()
  const sections = await page
    .locator('.context-menu-list:not(.submenu), #ayon-menu-content menu, #ayon-menu-content ul')
    .filter({ has: menuItem(page, 'Actions') })
    .first()
    .evaluate((list) => {
      const found: string[][] = [[]]
      for (const el of list.children) {
        if (el.matches('hr, [role="separator"]')) found.push([])
        else
          found[found.length - 1].push(
            el.getAttribute('aria-label') ??
              el.querySelector('.context-menu-label')?.textContent ??
              '',
          )
      }
      return found
    })
  await expect(async () => {
    await page.keyboard.press('Escape')
    await expect(menuItem(page, 'Actions')).toBeHidden({ timeout: 300 })
  }).toPass()
  return sections.find((labels) => labels.some((label) => label.startsWith('Actions')))
}

test.describe('web actions in right-click menus', () => {
  test('are a section in the order Open with, Review, Actions in every menu', async ({
    page,
    api,
    projectName,
  }) => {
    await requireAddon(api, 'review')
    await api.setWorkingViewSettings('versions', projectName, {})
    const { shot, versions } = await seedReviewVersions(api, projectName, [
      [{ media: MEDIA.stillImage }],
    ])
    const task = await api.createTask(projectName, {
      folderId: shot.id,
      name: 'comp',
      assignees: [adminCredentials().name],
    })
    const listId = await api.createEntityList(projectName, {
      label: 'Dailies',
      entityType: 'version',
    })
    await api.addEntityListItem(projectName, listId, versions[0].id)
    await fakeActions(page, () => DONE, [nukeAction])
    const forTask = ['Open with', 'Review', 'Actions']
    const forOthers = ['Review', 'Actions']

    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.nameCell('sh010').click({ button: 'right' })
    expect(await actionsSection(page)).toEqual(forOthers)
    await new HierarchySlicer(page).row('sh010').click({ button: 'right' })
    expect(await actionsSection(page)).toEqual(forOthers)
    await overview.expand('sh010')
    await overview.nameCell('comp').click({ button: 'right' })
    expect(await actionsSection(page)).toEqual(forTask)
    await overview.nameCell('comp').dblclick()
    const panel = new DetailsPanel(page)
    await panel.expectOpenFor('comp')
    await panel.openMoreMenu()
    await expect(menuItem(page, 'Open with')).toBeVisible()
    expect(await actionsSection(page)).toEqual(forTask)

    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.cell('renderMain', 'name').click({ button: 'right' })
    expect(await actionsSection(page)).toEqual(forOthers)
    await page.getByRole('button', { name: 'grid_view', exact: true }).click()
    await page.locator('.entity-card').first().click({ button: 'right' })
    expect(await actionsSection(page)).toEqual(forOthers)

    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.openList('Dailies')
    await lists.itemNameCells().first().click({ button: 'right' })
    expect(await actionsSection(page)).toEqual(forOthers)

    const dashboard = new DashboardTasksPage(page)
    await dashboard.goto()
    await dashboard.selectProject(projectName)
    await dashboard.card(task.id).click({ button: 'right' })
    expect(await actionsSection(page)).toEqual(forTask)
  })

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
    await menuItem(page, 'Actions').hover()
    await expect(menuItem(page, action.label)).toBeVisible()
    await expect(menuItem(page, reviewAction.label)).toBeHidden()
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

  test('are in the more menu of the details panel, with the Review item', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const runs = await fakeActions(page)
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    const panel = await overview.openDetails('sh010')

    // the Review addon's actions are in the Review item, not among the header's actions
    await expect(panel.root.locator(`.actions [data-tooltip="${action.label}"]`)).toBeVisible()
    await expect(panel.root.locator(`.actions [data-tooltip="${reviewAction.label}"]`)).toBeHidden()

    await panel.openMoreMenu()
    await menuItem(page, 'Actions').hover()
    await expect(menuItem(page, reviewAction.label)).toBeHidden()
    await menuItem(page, action.label).click()
    await expect.poll(() => runs.length).toBe(1)
    expect(runs.pop()).toMatchObject({
      entityType: 'folder',
      entityIds: [shot.id],
      entitySubtypes: ['Shot'],
    })

    await requireAddon(api, 'review')
    await panel.openMoreMenu()
    await menuItem(page, 'Review').hover()
    await expect(menuItem(page, 'Open in review')).toBeVisible()
    await expect(menuItem(page, 'Create new session')).toBeVisible()
    await menuItem(page, 'Add to review list').click()
    await expect(dialog(page, 'Add to review list')).toBeVisible()
  })

  test('applications a task opens in are under Open with', async ({ page, api, projectName }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const [comp, light] = await Promise.all(
      ['comp', 'light'].map((name) => api.createTask(projectName, { folderId: shot.id, name })),
    )
    const runs = await fakeActions(page, () => DONE, [nukeAction])
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')

    await overview.nameCell('comp').click({ button: 'right' })
    await menuItem(page, 'Actions').hover()
    await expect(menuItem(page, action.label)).toBeVisible()
    await expect(menuItem(page, 'Nuke 16.0')).toBeHidden()
    await menuItem(page, 'Open with').hover()
    await expect(menuItem(page, action.label)).toBeHidden()
    await menuItem(page, 'Nuke 16.0').click()
    await expect.poll(() => runs.length).toBe(1)
    expect(runs.pop()).toMatchObject({ entityType: 'task', entityIds: [comp.id] })

    // an application opens one task
    await overview.nameCell('light').click({ modifiers: ['ControlOrMeta'] })
    await overview.nameCell('light').click({ button: 'right' })
    await expect(menuItem(page, 'Actions')).toBeVisible()
    await expect(menuItem(page, 'Open with')).toBeHidden()
    await page.keyboard.press('Escape')

    await overview.nameCell('comp').dblclick()
    const panel = new DetailsPanel(page)
    await panel.expectOpenFor('comp')
    await panel.openMoreMenu()
    await menuItem(page, 'Open with').hover()
    await menuItem(page, 'Nuke 16.0').click()
    await expect.poll(() => runs.length).toBe(1)
    expect(runs.pop()).toMatchObject({ entityType: 'task', entityIds: [comp.id] })

    // the next task's actions don't load: not the ones of the previous task
    await page.route('**/api/actions/list?*', (route) =>
      route.request().postDataJSON().entityIds?.includes(light.id)
        ? route.fulfill({ status: 500, json: { detail: 'No actions' } })
        : route.fallback(),
    )
    await overview.nameCell('light').dblclick()
    await panel.openMoreMenu()
    await menuItem(page, 'Actions').hover()
    await expect(menuItem(page, 'Could not load the actions')).toBeVisible()
    await expect(menuItem(page, 'Open with')).toBeHidden()
  })

  test('the more menu never offers the actions of the previous selection', async ({
    page,
    api,
    projectName,
  }) => {
    await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const next = await api.createFolder(projectName, { name: 'sh020', folderType: 'Shot' })
    const runs = await fakeActions(page)
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    const panel = await overview.openDetails('sh010')
    await panel.openMoreMenu()
    await expect(menuItem(page, 'Actions')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menuItem(page, 'Actions')).toBeHidden()

    // the details of the next folder take a while
    let release = () => {}
    const released = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/graphql*', async (route) => {
      const body = route.request().postData() ?? ''
      if (body.includes('GetDetailsPanelFolder') && body.includes(next.id)) await released
      await route.continue()
    })
    await overview.nameCell('sh020').dblclick()
    await panel.openMoreMenu()
    await expect(menuItem(page, 'View data')).toBeVisible()
    await expect(menuItem(page, 'Actions')).toBeHidden()
    await expect(menuItem(page, 'Delete folder')).toBeHidden()

    release()
    await menuItem(page, 'Actions').hover()
    await menuItem(page, action.label).click()
    await expect.poll(() => runs.length).toBe(1)
    expect(runs.pop()).toMatchObject({ entityIds: [next.id] })
  })

  test('a panel opened from a breadcrumb has the Review item too', async ({
    page,
    api,
    projectName,
  }) => {
    await requireAddon(api, 'review')
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.createTask(projectName, { folderId: shot.id, name: 'comp' })
    await fakeActions(page)
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')
    await overview.nameCell('comp').dblclick()
    const path = page.locator('#entity-path')
    // the narrow panel collapses the path's first parts
    await path.locator('.more').hover()
    await path.getByText('sh010', { exact: true }).click()

    const slideOut = DetailsPanel.slideOut(page)
    await slideOut.expectOpenFor('sh010')
    await slideOut.openMoreMenu()
    await menuItem(page, 'Review').hover()
    await expect(menuItem(page, 'Open in review')).toBeVisible()
  })

  test('a version without a reviewable in the breadcrumb has no Review actions', async ({
    page,
    api,
    projectName,
  }) => {
    await api.setWorkingViewSettings('versions', projectName, {})
    await seedReviewVersions(api, projectName, [[{ media: MEDIA.stillImage }], []])
    await fakeActions(page)
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openDetails('v002')
    const versions = page.locator('#entity-path #versions')
    const disabled = menuItem(page, 'Review (all versions need reviewable)')
    // a click outside is ignored just after the menu opens
    const closeMenu = () =>
      expect(async () => {
        await page.mouse.click(5, 5)
        await expect(page.locator('.context-menu')).toBeHidden({ timeout: 300 })
      }).toPass()

    // the panel's own version
    await versions.locator('.label').click({ button: 'right', position: { x: 10, y: 8 } })
    await expect(disabled).toBeVisible()
    await closeMenu()

    // the product's other versions
    await versions.hover({ position: { x: 10, y: 8 } })
    await versions.getByText('v002', { exact: true }).click({ button: 'right' })
    await expect(disabled).toBeVisible()
    await closeMenu()
    await versions.hover({ position: { x: 10, y: 8 } })
    await versions.getByText('v001', { exact: true }).click({ button: 'right' })
    await menuItem(page, 'Review').hover()
    await expect(menuItem(page, 'Open in review')).toBeVisible()
  })

  test('the more menu has no actions for a selection that loaded in part', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const [, light] = await Promise.all(
      ['comp', 'light'].map((name) => api.createTask(projectName, { folderId: shot.id, name })),
    )
    await fakeActions(page)
    await page.route('**/graphql*', (route) => {
      const body = route.request().postData() ?? ''
      return body.includes('GetDetailsPanelTask') && body.includes(light.id)
        ? route.fulfill({ json: { data: { project: { task: null } } } })
        : route.fallback()
    })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')
    await overview.nameCell('comp').dblclick()
    const panel = new DetailsPanel(page)
    await panel.expectOpenFor('comp')
    expect(await panel.openMoreMenu()).toContain('Actions')
    await page.keyboard.press('Escape')

    const answered = page.waitForResponse((response) => {
      const body = response.request().postData() ?? ''
      return body.includes('GetDetailsPanelTask') && body.includes(light.id)
    })
    await overview
      .row('light')
      .locator('td')
      .first()
      .click({ modifiers: ['ControlOrMeta'] })
    await answered
    await page.waitForLoadState('networkidle')
    const labels = await panel.openMoreMenu()
    expect(labels).toContain('View data')
    expect(labels).not.toContain('Actions')
    expect(labels).not.toContain('Review')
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

  test('the home page has the Review item, with its dialogs', async ({
    page,
    api,
    projectName,
  }) => {
    await requireAddon(api, 'review')
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const task = await api.createTask(projectName, {
      folderId: shot.id,
      name: 'comp',
      assignees: [adminCredentials().name],
    })
    await fakeActions(page)
    const dashboard = new DashboardTasksPage(page)
    await dashboard.goto()
    await dashboard.selectProject(projectName)

    await dashboard.card(task.id).click({ button: 'right' })
    await menuItem(page, 'Actions').hover()
    await expect(menuItem(page, action.label)).toBeVisible()
    await expect(menuItem(page, reviewAction.label)).toBeHidden()
    await menuItem(page, 'Review').hover()
    await menuItem(page, 'Add to review list').click()
    const addDialog = dialog(page, 'Add to review list')
    await expect(addDialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(addDialog).toBeHidden()

    // again, and another dialog
    await dashboard.card(task.id).click({ button: 'right' })
    await menuItem(page, 'Review').hover()
    await menuItem(page, 'Create new session').click()
    await expect(dialog(page, 'Create Review Session')).toBeVisible()
  })

  for (const mode of ['production', 'staging', 'developer'] as const)
    test(`say when they are from another bundle: ${mode}`, async ({ page, api, projectName }) => {
      await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
      await fakeActions(page)
      // the mode is the user's: changed for the page only
      await page.route('**/api/info?*', async (route) => {
        const response = await route.fetch()
        const json = await response.json()
        json.user.attrib = { ...json.user.attrib, developerMode: mode === 'developer' }
        json.user.data = {
          ...json.user.data,
          frontendPreferences: {
            ...json.user.data?.frontendPreferences,
            stagingMode: mode === 'staging',
          },
        }
        await route.fulfill({ response, json })
      })
      const overview = new OverviewPage(page)
      await overview.goto(projectName)
      const marked = page.locator('[data-bundle-mode]')

      await overview.nameCell('sh010').click({ button: 'right' })
      await expect(menuItem(page, 'Actions')).toBeVisible()
      await expect(marked).toHaveCount(mode === 'production' ? 0 : 1)
      if (mode !== 'production') await expect(marked).toHaveAttribute('data-bundle-mode', mode)
      await page.keyboard.press('Escape')

      const panel = await overview.openDetails('sh010')
      await panel.openMoreMenu()
      await expect(menuItem(page, 'Actions')).toBeVisible()
      await expect(marked).toHaveCount(mode === 'production' ? 0 : 1)
    })

  test('stay inside a narrow window and in reach of the pointer', async ({
    page,
    api,
    projectName,
  }) => {
    const longAction = { ...action, identifier: 'e2e.long', label: 'A very long label '.repeat(8) }
    await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const runs = await fakeActions(page, () => DONE, [longAction])
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    const row = overview.row('sh010')
    await expect(row).toBeVisible()
    // as wide as the browser extension's popup
    await page.setViewportSize({ width: 440, height: 800 })
    const { y, height } = (await row.boundingBox())!

    for (const x of [120, 150]) {
      await page.mouse.click(x, y + height / 2, { button: 'right' })
      const item = menuItem(page, 'Actions')
      await item.hover()
      const list = page.locator('.context-menu .submenu')
      await expect(menuItem(page, action.label)).toBeVisible()
      const box = (await list.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(440)

      // step by step, as a hand moves
      const target = (await menuItem(page, action.label).boundingBox())!
      await page.mouse.move(target.x + 40, target.y + target.height / 2, { steps: 15 })
      await page.mouse.down()
      await page.mouse.up()
      await expect.poll(() => runs.length).toBe(1)
      runs.pop()
    }
  })

  test('open at once when the pointer goes from one to the next', async ({
    page,
    api,
    projectName,
  }) => {
    await requireAddon(api, 'review')
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.createTask(projectName, { folderId: shot.id, name: 'comp' })
    // a sub-menu as tall as a studio's list of applications
    const applications = Array.from({ length: 8 }, (_, i) => ({
      ...nukeAction,
      identifier: `application.launch.nuke/${i}`,
      label: `${i}.0`,
    }))
    await fakeActions(page, () => DONE, applications)
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')
    await overview.nameCell('comp').click({ button: 'right' })
    const from = (await menuItem(page, 'Open with').boundingBox())!
    const to = (await menuItem(page, 'Review').boundingBox())!
    const start = { x: from.x + 80, y: from.y + from.height / 2 }
    await page.mouse.move(start.x, start.y)
    await expect(menuItem(page, 'Nuke 7.0')).toBeVisible()

    // from the pointer's last move to the open sub-menu
    await page.evaluate(() => {
      const times = { move: 0, open: 0 }
      Object.assign(window, { menuTimes: times })
      document.addEventListener('mousemove', () => (times.move = performance.now()), true)
      new MutationObserver(() => {
        if (!times.open && document.body.innerText.includes('Open in review'))
          times.open = performance.now()
      }).observe(document.body, { childList: true, subtree: true })
    })
    // down, drifting a little towards the open sub-menu, like a hand
    const steps = 12
    for (let step = 1; step <= steps; step++) {
      await page.mouse.move(
        start.x + step,
        start.y + ((to.y + to.height / 2 - start.y) * step) / steps,
      )
      await page.waitForTimeout(12)
    }
    await expect(menuItem(page, 'Open in review')).toBeVisible()
    const delay = await page.evaluate(() => {
      const { move, open } = (window as any).menuTimes
      return open - move
    })
    expect(delay).toBeLessThan(75)
  })

  test('let the pointer cross another item on its way to an open sub-menu', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.createTask(projectName, { folderId: shot.id, name: 'comp' })
    const runs = await fakeActions(page, () => DONE, [nukeAction])
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sh010')
    const row = overview.row('comp')
    await expect(row).toBeVisible()
    // as wide as the browser extension's popup: the sub-menu is below its item, over the next one
    await page.setViewportSize({ width: 440, height: 800 })
    const { y, height } = (await row.boundingBox())!
    const nuke = menuItem(page, 'Nuke 16.0')

    for (const x of [120, 150]) {
      // again when the machine holds the pointer still for a moment: that is resting on the item
      await expect(async () => {
        await page.mouse.click(x, y + height / 2, { button: 'right' })
        const from = (await menuItem(page, 'Open with').boundingBox())!
        const start = { x: from.x + 60, y: from.y + from.height / 2 }
        await page.mouse.move(start.x, start.y)
        await expect(nuke).toBeVisible({ timeout: 2000 })
        const to = (await nuke.boundingBox())!
        const end = { x: to.x + 40, y: to.y + to.height / 2 }
        const nextItem = page
          .locator('.context-menu-item', { has: menuItem(page, 'Open with') })
          .locator('xpath=following-sibling::li[1]')
        const next = (await nextItem.boundingBox())!
        expect(end.y).toBeGreaterThan(next.y)

        // a straight line in about 300 ms
        const steps = 15
        for (let step = 1; step <= steps; step++) {
          await page.mouse.move(
            start.x + ((end.x - start.x) * step) / steps,
            start.y + ((end.y - start.y) * step) / steps,
          )
          await page.waitForTimeout(20)
        }
        await expect(nuke).toBeVisible({ timeout: 300 })
      }).toPass({ timeout: 20_000 })
      await page.mouse.down()
      await page.mouse.up()
      await expect.poll(() => runs.length).toBe(1)
      expect(runs.pop()).toMatchObject({ entityType: 'task' })
    }

    // resting on the item in between opens its own sub-menu
    await page.mouse.click(120, y + height / 2, { button: 'right' })
    await menuItem(page, 'Open with').hover({ position: { x: 60, y: 10 } })
    await expect(nuke).toBeVisible()
    await menuItem(page, 'Actions').hover({ position: { x: 60, y: 10 } })
    await expect(menuItem(page, action.label)).toBeVisible()
    await expect(nuke).toBeHidden()

    // and the keyboard does too
    await menuItem(page, 'Open with').focus()
    await page.keyboard.press('Enter')
    await expect(nuke).toBeVisible()
  })
})
