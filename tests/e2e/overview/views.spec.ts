import { toast } from '@ynput/ayon-e2e'
import { OverviewPage } from '../pages/OverviewPage'
import { ViewsMenu } from '../pages/ViewsMenu'
import { answerConfirm, expect, expectConfirm, recordChanges, test } from '../support/confirm'
import { requireAddon } from '../support/addons'

const columns = (...names: string[]) => ({
  columns: names.map((name) => ({ name, visible: true })),
})

test.describe('overview views', () => {
  test('saving over a view asks first', async ({ page, api, projectName }) => {
    await requireAddon(api, 'powerpack', { license: true })
    const url = `/api/views/overview?project_name=${projectName}`
    const createView = async (label: string) =>
      (await api.post(url, { label, working: false, settings: columns('name', 'status') })).id
    const [target, other] = [await createView('Lighting'), await createView('Animation')]
    await api.setWorkingViewColumns('overview', projectName, ['name', 'subType'])
    const shownColumns = async (id: string) => {
      const view = await api.get(`/api/views/overview/${id}?project_name=${projectName}`)
      return view.settings.columns.filter((c: any) => c.visible !== false).map((c: any) => c.name)
    }
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    const views = new ViewsMenu(page)
    await views.open()
    const changes = recordChanges(page, new RegExp(`/views/overview/(${target}|${other})$`))

    await views.askSaveOver('Lighting')
    await expectConfirm(page, {
      header: 'Confirm save',
      message: 'Save current view settings and overwrite this view?',
      cancel: 'No',
      confirm: 'Yes',
    })
    await answerConfirm(page, 'No')
    // the menu is still there to pick the right view
    await expect(views.item('Lighting')).toBeVisible()
    expect(await shownColumns(target)).toEqual(['name', 'status'])
    expect(changes).toEqual([])

    await views.askSaveOver('Lighting')
    await answerConfirm(page, 'Yes')

    await expect.poll(() => shownColumns(target)).toContain('subType')
    expect(await shownColumns(target)).not.toContain('status')
    expect(await shownColumns(other)).toEqual(['name', 'status'])
    expect(changes).toEqual([`PATCH /api/views/overview/${target}`])
  })

  test('removing the default view of a project asks first', async ({ page, api, projectName }) => {
    await requireAddon(api, 'powerpack', { license: true })
    const base = `/api/views/overview/base?project_name=${projectName}`
    const { id } = await api.post(`/api/views/overview?project_name=${projectName}`, {
      label: '__base__',
      working: false,
      settings: columns('name', 'status'),
    })
    const baseId = () =>
      api.get(base).then(
        (view) => view.id,
        () => undefined,
      )
    await expect.poll(baseId).toBe(id)
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    const views = new ViewsMenu(page)
    await views.open()
    const changes = recordChanges(page, /^DELETE /)

    await views.askRemoveDefault('Project')
    await expectConfirm(page, {
      header: 'Remove Default view',
      message: 'Are you sure you want to remove this default view?',
      cancel: 'Cancel',
      confirm: 'Remove',
    })
    await answerConfirm(page, 'close')
    await expect(views.defaultView('Project', true)).toBeVisible()
    expect(await baseId()).toBe(id)
    expect(changes).toEqual([])

    await views.askRemoveDefault('Project')
    await answerConfirm(page, 'Remove')

    await expect(toast(page, 'Project default view removed successfully')).toBeVisible()
    await expect(views.defaultView('Project', false)).toBeVisible()
    expect(await baseId()).toBeUndefined()
    expect(changes).toEqual([`DELETE /api/views/overview/${id}`])
  })

  test('removing the default view of the studio asks first', async ({
    page,
    projectName,
    server,
  }) => {
    // it is everyone's: only the page sees it, and `server` answers its removal
    let base: object | null = {
      id: 'e2ebase',
      label: '__base__',
      scope: 'studio',
      working: false,
      settings: {},
    }
    await page.route(
      (url) => url.pathname === '/api/views/overview/base' && !url.searchParams.has('project_name'),
      (route) =>
        base
          ? route.fulfill({ json: base })
          : route.fulfill({ status: 404, json: { code: 404, detail: 'View not found' } }),
    )
    server.on('DELETE', '/api/views/overview/e2ebase', { apply: () => (base = null) })
    // the user's own view, which the page may save
    server.on('POST', '/api/views/overview')
    const removals = () => server.changes.filter((change) => change.startsWith('DELETE'))
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    const views = new ViewsMenu(page)
    await views.open()

    await views.askRemoveDefault('Studio')
    await expectConfirm(page, {
      header: 'Remove Default view',
      message: 'Are you sure you want to remove this default view?',
      cancel: 'Cancel',
      confirm: 'Remove',
    })
    await answerConfirm(page, 'Cancel')
    await expect(views.defaultView('Studio', true)).toBeVisible()
    expect(removals()).toEqual([])

    await views.askRemoveDefault('Studio')
    await answerConfirm(page, 'Remove')
    await expect(toast(page, 'Studio default view removed successfully')).toBeVisible()
    await expect(views.defaultView('Studio', false)).toBeVisible()
    expect(removals()).toEqual(['DELETE /api/views/overview/e2ebase'])
  })
})
