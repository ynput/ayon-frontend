import { Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { confirmDialog, dialog, menuItem, toast } from '@ynput/ayon-e2e'
import { AyonApi } from '../support/api'
import { AttributesPage } from '../pages/AttributesPage'
import { DetailsPanel } from '../pages/DetailsPanel'
import { OverviewPage } from '../pages/OverviewPage'
import { ProductsPage } from '../pages/ProductsPage'
import { ProjectsManagerPage } from '../pages/ProjectsManagerPage'

const seedShot = async (api: AyonApi, projectName: string) => {
  expect((await api.getProject(projectName)).attrib.resolutionWidth).not.toBe(4096)
  const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  const task = await api.createTask(projectName, { folderId: folder.id, name: 'anim' })
  return { folder, task }
}

const setResolutionWidth = async (
  manager: ProjectsManagerPage,
  projectName: string,
  width: number,
) => {
  await manager.goto('anatomy', projectName)
  await manager.anatomy.expand('Attributes')
  const input = manager.anatomy.field('root_attributes_resolutionWidth').getByRole('spinbutton')
  await input.fill(String(width))
  await input.blur()
  await manager.saveAnatomy()
}

const openOverviewWithWidth = async (page: Page, api: AyonApi, projectName: string) => {
  await api.setWorkingViewColumns('overview', projectName, ['name', 'attrib_resolutionWidth'])
  const overview = new OverviewPage(page)
  await overview.goto(projectName)
  await overview.expand('sh010')
  return overview
}

test.describe('project anatomy: attributes and roots', () => {
  test('tasks inherit a project attribute changed in the anatomy', async ({
    page,
    api,
    projectName,
  }) => {
    const { task } = await seedShot(api, projectName)
    const manager = new ProjectsManagerPage(page)

    await setResolutionWidth(manager, projectName, 4096)

    await expect
      .poll(async () => {
        const { attrib, ownAttrib } = await api.getTask(projectName, task.id)
        return { width: attrib.resolutionWidth, own: ownAttrib.includes('resolutionWidth') }
      })
      .toEqual({ width: 4096, own: false })
    const overview = await openOverviewWithWidth(page, api, projectName)
    await expect(overview.cell('anim', 'attrib_resolutionWidth')).toHaveText('4096')
    await expect(
      overview.cell('anim', 'attrib_resolutionWidth').locator('.inherited'),
    ).toBeVisible()
  })

  test('folders at every level inherit a project attribute changed in the anatomy', async ({
    page,
    api,
    projectName,
  }) => {
    const { folder } = await seedShot(api, projectName)
    const child = await api.createFolder(projectName, { name: 'fg', parentId: folder.id })
    const overridden = await api.createFolder(projectName, {
      name: 'bg',
      parentId: folder.id,
      attrib: { resolutionWidth: 1280 },
    })
    const manager = new ProjectsManagerPage(page)

    await setResolutionWidth(manager, projectName, 4096)

    await expect
      .poll(async () =>
        (
          await Promise.all(
            [folder, child, overridden].map((f) => api.getFolder(projectName, f.id)),
          )
        ).map((f) => f.attrib.resolutionWidth),
      )
      .toEqual([4096, 4096, 1280])
    const list = await api.get(`/api/projects/${projectName}/folders`, { attrib: true })
    expect(
      Object.fromEntries(list.folders.map((f: any) => [f.name, f.attrib.resolutionWidth])),
    ).toEqual({ sh010: 4096, fg: 4096, bg: 1280 })
    const overview = await openOverviewWithWidth(page, api, projectName)
    for (const name of ['sh010', 'fg']) {
      await expect(overview.cell(name, 'attrib_resolutionWidth')).toHaveText('4096')
      await expect(
        overview.cell(name, 'attrib_resolutionWidth').locator('.inherited'),
      ).toBeVisible()
    }
    await expect(overview.cell('bg', 'attrib_resolutionWidth')).toHaveText('1280')
    await expect(overview.cell('bg', 'attrib_resolutionWidth').locator('.inherited')).toHaveCount(0)
  })

  test('a folder created in the overview starts with the project attribute values', async ({
    page,
    api,
    projectName,
  }) => {
    const manager = new ProjectsManagerPage(page)
    await manager.goto('anatomy', projectName)
    await manager.anatomy.expand('Attributes')
    const frameStart = manager.anatomy.field('root_attributes_frameStart').getByRole('spinbutton')
    await frameStart.fill('86400')
    await frameStart.blur()
    await manager.saveAnatomy()
    await expect.poll(async () => (await api.getProject(projectName)).attrib.frameStart).toBe(86400)

    await api.setWorkingViewColumns('overview', projectName, ['name', 'attrib_frameStart'])
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.createFolder({ label: 'sq010', type: 'Sequence' })

    await expect(overview.cell('sq010', 'attrib_frameStart')).toHaveText('86400')
    await expect(overview.cell('sq010', 'attrib_frameStart').locator('.inherited')).toBeVisible()
    await expect
      .poll(async () => (await api.listFolders(projectName)).map((f) => f.name))
      .toEqual(['sq010'])
    const [folder] = await api.listFolders(projectName)
    const { attrib, ownAttrib } = await api.getFolder(projectName, folder.id)
    expect(attrib.frameStart).toBe(86400)
    expect(ownAttrib).not.toContain('frameStart')
  })

  test('a project root changed in the anatomy resolves the paths of published files', async ({
    page,
    context,
    api,
    projectName,
  }) => {
    const [root] = (await api.getProjectAnatomy(projectName)).roots
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const product = await api.createProduct(projectName, { folderId: folder.id, name: 'plate' })
    const version = await api.createVersion(projectName, { productId: product.id })
    await api.createRepresentation(projectName, {
      versionId: version.id,
      name: 'exr',
      files: [`{root[${root.name}]}/shots/sh010/plate.exr`],
    })
    const manager = new ProjectsManagerPage(page)
    await manager.goto('anatomy', projectName)
    await manager.anatomy.expand('Roots')

    await manager.anatomy.fillText('root_roots_0_linux', '/mnt/e2e/projects')
    await manager.saveAnatomy()

    await expect
      .poll(async () => (await api.getProjectAnatomy(projectName)).roots[0])
      .toEqual({ ...root, linux: '/mnt/e2e/projects' })
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openDetails('plate - v001')
    const panel = new DetailsPanel(page)
    await panel.openTab('files')
    await panel.root.getByRole('row', { name: /exr/ }).click({ button: 'right' })
    await menuItem(page, 'Copy path').hover()
    await menuItem(page, 'Copy Linux path').click()

    const path = '/mnt/e2e/projects/shots/sh010/plate.exr'
    await expect(toast(page, `Copied To Clipboard: ${path}`)).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(path)
  })
})

test.describe('attribute library', () => {
  test('the header and the rows are as high as in the other tables', async ({ page }) => {
    const library = new AttributesPage(page)
    await library.goto()
    const box = async (row: number) => (await library.rows.nth(row).boundingBox())!
    // the first row is the header, with the line below it
    await expect.poll(async () => (await box(1)).y - (await box(0)).y).toBe(32)
    await expect.poll(async () => (await box(1)).height).toBe(32)
    await expect.poll(async () => (await box(2)).y - (await box(1)).y).toBe(32)
  })

  test('the context menu keeps the selection, the panel closes without changes', async ({
    page,
    api,
  }) => {
    const { attributes } = await api.get('/api/attributes')
    const titleOf = (name: string) => attributes.find((a: any) => a.name === name).data.title
    const library = new AttributesPage(page)
    await library.goto()
    await library.filter('resolution')
    await library.select('resolutionHeight')

    await library.row('resolutionWidth').click({ button: 'right' })
    await expect(menuItem(page, 'Delete')).toBeVisible()
    await library.expectSelected('resolutionHeight')
    await library.expectSelected('resolutionWidth', false)
    await page.keyboard.press('Escape')

    await library.select('resolutionWidth')
    const editor = library.editor
    await expect(editor.getByRole('heading', { name: titleOf('resolutionWidth') })).toBeVisible()
    await expect(editor.getByRole('textbox').first()).toHaveValue(titleOf('resolutionWidth'))
    await editor.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(editor).toBeHidden()
    await expect(page.getByText('Unsaved Changes')).toBeHidden()
    await library.expectUnsaved('resolutionWidth', false)
  })

  test('filter attributes by scope, type, origin and inherit', async ({ page }) => {
    const library = new AttributesPage(page)
    await library.goto()

    await library.filters.add('Scope', 'User')
    await library.filters.close()
    await expect(library.row('fullName')).toBeVisible()
    await expect(library.row('resolutionWidth')).toBeHidden()

    await library.filters.add('Type', 'Checkbox')
    await library.filters.close()
    await expect(library.row('developerMode')).toBeVisible()
    await expect(library.row('fullName')).toBeHidden()

    await library.filters.add('Origin', 'Custom')
    await library.filters.close()
    await expect(library.row('developerMode')).toBeHidden()

    for (const label of ['Scope', 'Type', 'Origin']) await library.filters.remove(label)
    await library.filters.add('Inherit', 'Not inherited')
    await library.filters.close()
    await expect(library.row('description')).toBeVisible()
    await expect(library.row('resolutionWidth')).toBeHidden()
  })

  test('selecting an attribute opens it in the panel, edits wait for save', async ({
    page,
    api,
  }) => {
    const { attributes } = await api.get('/api/attributes')
    const titleOf = (name: string) => attributes.find((a: any) => a.name === name).data.title
    const library = new AttributesPage(page)
    await library.goto()
    await library.filter('resolution')
    await expect(library.editor).toBeHidden()

    await library.select('resolutionWidth')
    const title = library.editor.getByRole('textbox').first()
    await expect(title).toHaveValue(titleOf('resolutionWidth'))

    await library.select('resolutionHeight')
    await expect(title).toHaveValue(titleOf('resolutionHeight'))

    // the edit stays in the page until "Save changes", the test never saves
    await title.fill('Height edited')
    await expect(library.row('resolutionHeight')).toContainText('Height edited')
    await expect(page.getByText('Unsaved changes')).toBeVisible()
    await library.expectUnsaved('resolutionHeight')
    await library.expectUnsaved('resolutionWidth', false)
    await page.getByRole('button', { name: 'Clear changes' }).click()
    await library.expectUnsaved('resolutionHeight', false)
    await expect(title).toHaveValue(titleOf('resolutionHeight'))
  })

  test('dragging a row in a filtered list keeps the hidden attributes', async ({ page, api }) => {
    const { attributes } = await api.get('/api/attributes')
    const names: string[] = attributes.map((a: any) => a.name)
    const shown = names.filter((name) => /^resolution(Width|Height)$/.test(name))
    const saved = new Promise<any[]>((resolve) =>
      page.route('**/api/attributes', async (route) => {
        if (route.request().method() !== 'PUT') return route.fallback()
        resolve(route.request().postDataJSON().attributes)
        await route.fulfill({ status: 204 })
      }),
    )
    const library = new AttributesPage(page)
    await library.goto()
    await library.filter('resolution')

    await library.drag(shown[0], shown[1])
    await library.expectUnsaved(shown[0])
    await page.getByRole('button', { name: 'Save changes' }).click()

    const savedAttributes = await saved
    const expected = names.filter((name) => name !== shown[0])
    expected.splice(expected.indexOf(shown[1]) + 1, 0, shown[0])
    expect(savedAttributes.map((a) => a.name)).toEqual(expected)
    expect(savedAttributes.map((a) => a.position)).toEqual(expected.map((_, i) => i))
  })

  test('move a row with the keyboard', async ({ page, api }) => {
    const { attributes } = await api.get('/api/attributes')
    const [first, second, third, fourth]: string[] = attributes.map((a: any) => a.name)
    const library = new AttributesPage(page)
    await library.goto()
    // the first row is the header
    await expect(library.row(first)).toHaveAttribute('aria-rowindex', '2')

    await library.moveDownWithKeys(first, [second, third])

    // the arrow keys moved the row, not the selection
    for (const name of [first, second, third]) await library.expectSelected(name, false)
    await expect(library.editor).toBeHidden()

    for (const [i, name] of [second, third, first, fourth].entries()) {
      await expect(library.row(name)).toHaveAttribute('aria-rowindex', String(i + 2))
    }
    await expect(page.getByText('Unsaved changes')).toBeVisible()

    // dropped: they change the selection again
    await page.keyboard.press('ArrowDown')
    await expect(library.editor).toBeVisible()
  })

  test('the tooltip of a title shows the name of the attribute', async ({ page }) => {
    const library = new AttributesPage(page)
    await library.goto()
    await expect(library.column('Title')).toBeVisible()
    await expect(library.column('Name')).toHaveCount(0)
    await expect(library.row('fps').getByTitle('FPS (fps)', { exact: true })).toBeVisible()
    // the search still finds it by its name
    await library.filter('frameStart')
    await expect(library.row('frameStart')).toBeVisible()
  })

  test('the type has its icon before the label', async ({ page }) => {
    const library = new AttributesPage(page)
    await library.goto()
    for (const [name, icon, label] of [
      // a whole and a decimal number are both a Number
      ['resolutionWidth', 'pin', 'Number'],
      ['fps', 'pin', 'Number'],
      ['fullName', 'title', 'Text'],
      ['developerMode', 'check_box', 'Checkbox'],
    ])
      await expect(library.cell(name, 'Type')).toHaveText(`${icon}${label}`)
  })

  test('rows of a sorted list can not be moved', async ({ page }) => {
    const library = new AttributesPage(page)
    await library.goto()
    await library.filter('resolution')
    await expect(library.handle('resolutionWidth')).toBeVisible()

    await library.sort('Title')
    await expect(library.handle('resolutionWidth')).toBeHidden()
    await expect(library.row('resolutionWidth')).toBeVisible()

    // the third click clears the sort
    await library.sort('Title')
    await library.sort('Title')
    await expect(library.handle('resolutionWidth')).toBeVisible()
  })

  test('sorting leaves the columns in place, and a resized column keeps its width', async ({
    page,
  }) => {
    const library = new AttributesPage(page)
    await library.goto()
    const box = async (header: string) => (await library.column(header).boundingBox())!
    const title = await box('Title')
    // sorted rows have no handles, the column of the handles stays
    await library.sort('Title')
    await expect(library.handle('resolutionWidth')).toBeHidden()
    expect((await box('Title')).x).toBe(title.x)

    await library.widenColumn('Title', 80)
    await expect.poll(async () => (await box('Title')).width).toBeGreaterThan(title.width + 60)
    const { width } = await box('Title')
    await page.reload()
    await expect(library.row('resolutionWidth')).toBeVisible()
    expect((await box('Title')).width).toBe(width)
    // the sort is not kept, so the rows can be moved again
    await expect(library.handle('resolutionWidth')).toBeVisible()
  })

  test('a new attribute saves only the settings of its final type', async ({ page }) => {
    const saved = new Promise<any[]>((resolve) =>
      page.route('**/api/attributes', async (route) => {
        if (route.request().method() !== 'PUT') return route.fallback()
        resolve(route.request().postDataJSON().attributes)
        await route.fulfill({ status: 204 })
      }),
    )
    const library = new AttributesPage(page)
    await library.goto()
    await page.getByRole('button', { name: 'Add attribute' }).click()
    await dialog(page, 'New attribute').getByRole('textbox').first().fill('Shot length')
    const editor = dialog(page, 'Shot length')

    await library.field(editor, 'MaxLength').getByRole('textbox').fill('10')
    await library.field(editor, 'Field type').getByRole('button').first().click()
    await page.locator('.options [data-value="number"]').click()
    await expect(library.field(editor, 'MaxLength')).toBeHidden()
    await editor.getByRole('button', { name: 'Add attribute' }).click()
    await page.getByRole('button', { name: 'Save changes' }).click()

    const attribute = (await saved).find((a) => a.name === 'shotLength')
    expect(attribute.data.type).toBe('integer')
    expect(attribute.data).not.toHaveProperty('maxLength')
    await expect(toast(page, 'Attribute set saved')).toBeVisible()
  })
  test('a name typed by hand is kept as typed', async ({ page }) => {
    const library = new AttributesPage(page)
    await library.goto()
    await page.getByRole('button', { name: 'Add attribute' }).click()
    await dialog(page, 'New attribute').getByRole('textbox').first().fill('Test')
    const editor = dialog(page, 'Test')
    const typeName = async (name: string) => {
      await editor.getByRole('button', { name: 'Edit Name' }).click()
      await editor.getByRole('textbox', { name: 'Name', exact: true }).fill(name)
      await page.keyboard.press('Enter')
    }

    await typeName('test HDR')
    await expect(editor.getByText('Invalid attribute name')).toBeVisible()
    await typeName('testHDR')
    await expect(editor.getByText('Invalid attribute name')).toBeHidden()
    await editor.getByRole('button', { name: 'Add attribute' }).click()

    await expect(library.row('testHDR')).toBeVisible()
  })

  test('leaving the page with an unsaved attribute asks first', async ({ page }) => {
    const library = new AttributesPage(page)
    await library.goto()
    await page.getByRole('button', { name: 'Add attribute' }).click()
    await dialog(page, 'New attribute').getByRole('textbox').first().fill('Unsaved check')
    const editor = dialog(page, 'Unsaved check')
    await editor.getByRole('button', { name: 'Add attribute' }).click()
    await expect(editor).toBeHidden()
    await library.expectUnsaved('unsavedCheck')

    const bundles = page.getByRole('link', { name: 'Bundles', exact: true })
    await bundles.click()
    const prompt = confirmDialog(page)
    await expect(prompt).toContainText('The attributes have unsaved changes')
    await prompt.getByRole('button', { name: 'Stay' }).click()
    await expect(prompt).toBeHidden()
    await expect(page).toHaveURL(/\/settings\/attributes(\?|$)/)
    await library.expectUnsaved('unsavedCheck')

    // the next page loads slowly: this one stays until it is there, and must not ask again
    await page.route('**/assets/*.js', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1_000))
      await route.continue()
    })
    await bundles.click()
    await prompt.getByRole('button', { name: 'Leave' }).click()
    await expect(page).toHaveURL(/\/settings\/bundles(\?|$)/)

    // the change is gone, so leaving again does not ask
    await page.getByRole('link', { name: 'Attributes', exact: true }).click()
    await expect(library.row('resolutionWidth')).toBeVisible()
    await expect(library.row('unsavedCheck')).toBeHidden()
    await bundles.click()
    await expect(page).toHaveURL(/\/settings\/bundles(\?|$)/)
  })

  test('clear changes resets the limits of the open attribute', async ({ page }) => {
    const library = new AttributesPage(page)
    await library.goto()
    await library.select('fps')
    const orEqual = library.field(library.editor, 'Min').getByRole('button', { name: '≥' })
    await expect(orEqual).not.toHaveClass(/\bselected\b/)

    await orEqual.click()
    await expect(orEqual).toHaveClass(/\bselected\b/)
    await page.getByRole('button', { name: 'Clear changes' }).click()

    await expect(orEqual).not.toHaveClass(/\bselected\b/)
    await library.expectUnsaved('fps', false)
  })

  test('a failed save keeps the edits, an emptied limit is removed', async ({ page }) => {
    let fail = true
    let saved: any[] = []
    await page.route('**/api/attributes', async (route) => {
      if (route.request().method() !== 'PUT') return route.fallback()
      saved = route.request().postDataJSON().attributes
      await route.fulfill(fail ? { status: 500, json: { detail: 'Nope' } } : { status: 204 })
    })
    const library = new AttributesPage(page)
    await library.goto()
    await library.select('fps')
    const min = library.field(library.editor, 'Min').getByRole('spinbutton')
    await min.fill('')
    const refetched = page.waitForResponse(
      (r) => r.url().endsWith('/api/attributes') && r.request().method() === 'GET',
    )
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(toast(page, 'Unable to set attributes: Nope')).toBeVisible()
    await refetched

    await library.expectUnsaved('fps')
    await expect(min).toHaveValue('')
    fail = false
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(toast(page, 'Attribute set saved')).toBeVisible()
    const { data } = saved.find((a) => a.name === 'fps')
    expect(data.gt ?? null).toBeNull()
    expect(data.ge ?? null).toBeNull()
  })
})
