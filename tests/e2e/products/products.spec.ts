import { Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { DetailsPanel } from '../pages/DetailsPanel'
import { addToList } from '../pages/ListsPage'
import { ProductsPage } from '../pages/ProductsPage'
import { AyonApi } from '../support/api'
import { menuItem } from '@ynput/ayon-e2e'

// FLAG: a project's products page without a working view of its own takes the studio's default view,
// which can be the grid: each test starts from AYON's default table
test.beforeEach(async ({ api, projectName }) => {
  await api.setWorkingViewSettings('versions', projectName, {})
})

test.describe('products', () => {
  test('published versions are listed with their product', async ({ page, api, projectName }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, {
      folderId: shot.id,
      name: 'renderMain',
      productType: 'render',
    })
    await api.createVersion(projectName, { productId: render.id, version: 1 })
    await api.createVersion(projectName, { productId: render.id, version: 2 })
    const model = await api.createProduct(projectName, {
      folderId: shot.id,
      name: 'modelMain',
      productType: 'model',
    })
    await api.createVersion(projectName, { productId: model.id, version: 1 })

    await page.goto(`/projects/${projectName}/products`)

    // AYON's default view lists every version as a row
    await expect(page.getByRole('row').filter({ hasText: 'renderMain - v002' })).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.getByRole('row').filter({ hasText: 'renderMain - v001' })).toBeVisible()
    await expect(page.getByRole('row').filter({ hasText: 'modelMain - v001' })).toBeVisible()
    await expect(page.getByRole('row').filter({ hasText: /Main - v\d{3}/ })).toHaveCount(3)
  })

  test('double clicking a product opens its details', async ({ page, api, projectName }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
    await api.createVersion(projectName, { productId: render.id, version: 1 })

    await page.goto(`/projects/${projectName}/products`)
    const renderRow = page.getByRole('row').filter({ hasText: 'renderMain' }).first()
    await expect(renderRow).toBeVisible({ timeout: 30_000 })
    await renderRow.getByText('renderMain').dblclick()

    await new DetailsPanel(page).expectOpenFor('renderMain')
  })

  test('right-clicking another card in the grid keeps the selection', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
    const v1 = await api.createVersion(projectName, { productId: render.id, version: 1 })
    const v2 = await api.createVersion(projectName, { productId: render.id, version: 2 })
    const listId = await api.createEntityList(projectName, {
      label: 'Dailies versions',
      entityType: 'version',
    })

    const products = new ProductsPage(page)
    await products.goto(projectName)
    await page.getByRole('button', { name: 'grid_view', exact: true }).click()
    const card = (id: string) => page.locator(`[data-entity-id="${id}"] .entity-card`)
    const panel = new DetailsPanel(page)
    await card(v1.id).getByText('renderMain').click()
    await expect(panel.header).toContainText('v001')

    await card(v2.id).click({ button: 'right' })

    await expect(menuItem(page, 'Add to list (v002)')).toBeVisible()
    await expect(card(v1.id)).toHaveClass(/active/)
    await expect(card(v2.id)).not.toHaveClass(/active/)
    await expect(panel.header).toContainText('v001')

    await menuItem(page, 'Add to list (v002)').click()
    await addToList(page, 'Dailies versions')

    await expect
      .poll(async () => (await api.getEntityList(projectName, listId)).items.map((i) => i.entityId))
      .toEqual([v2.id])
    await expect(card(v1.id)).toHaveClass(/active/)
    await expect(card(v2.id)).not.toHaveClass(/active/)
    await expect(panel.header).toContainText('v001')

    await card(v2.id).click({ button: 'right' })
    await menuItem(page, 'Show details').click()

    await expect(panel.header).toContainText('v002')
    await expect(card(v2.id)).toHaveClass(/active/)
    await expect(card(v1.id)).not.toHaveClass(/active/)
  })
})

test.describe('products folder columns', () => {
  const FRAME_START = 'folder_attrib_frameStart'
  const FRAME_END = 'folder_attrib_frameEnd'
  const STATUS = 'folder_status'
  const TAGS = 'folder_tags'

  // sq010 (frameStart 990) > sh010, sh020, sh030 with one product each, a second product in sh010
  // and one in sq010 itself
  const seedShots = async (api: AyonApi, projectName: string) => {
    await api.patch(`/api/projects/${projectName}`, {
      // a project start frame none of the folders use, so an inherited value shows where it comes from
      attrib: { frameStart: 1 },
      tags: [
        { name: 'hero', color: '#ff2450' },
        { name: 'rush', color: '#5be1c6' },
        { name: 'keep', color: '#888888' },
      ],
    })
    const sq010 = await api.createFolder(projectName, {
      name: 'sq010',
      folderType: 'Sequence',
      attrib: { frameStart: 990 },
    })
    const shots: { id: string; row: string; versionId: string }[] = []
    for (const [name, frameStart, status, tags] of [
      ['sh010', 1001, 'Not ready', ['hero', 'keep']],
      ['sh020', 1002, 'Not ready', ['keep']],
      ['sh030', 1003, 'In progress', ['keep']],
    ] as const) {
      const folder = await api.createFolder(projectName, {
        name,
        folderType: 'Shot',
        parentId: sq010.id,
        attrib: { frameStart },
        status,
        tags,
      })
      const product = await api.createProduct(projectName, {
        folderId: folder.id,
        name: `render_${name}`,
        productType: 'render',
      })
      const version = await api.createVersion(projectName, { productId: product.id, version: 1 })
      shots.push({ id: folder.id, row: `render_${name} - v001`, versionId: version.id })
    }
    const comp = await api.createProduct(projectName, {
      folderId: shots[0].id,
      name: 'comp_sh010',
      productType: 'render',
    })
    await api.createVersion(projectName, { productId: comp.id, version: 1 })
    const plate = await api.createProduct(projectName, {
      folderId: sq010.id,
      name: 'plate_sq010',
      productType: 'plate',
    })
    await api.createVersion(projectName, { productId: plate.id, version: 1 })
    await api.setWorkingViewColumns('versions', projectName, ['name', FRAME_START, STATUS, TAGS])
    return { shots, compRow: 'comp_sh010 - v001', plateRow: 'plate_sq010 - v001' }
  }

  const openProducts = async (page: Page, projectName: string) => {
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await expect(products.columnHeader(FRAME_START)).toContainText('Folder Start frame')
    await expect(products.columnHeader(STATUS)).toContainText('Folder status')
    await expect(products.columnHeader(TAGS)).toContainText('Folder tags')
    return products
  }

  // click the left edge of the cells, as a user selecting cells rather than opening an editor
  const selectCells = async (products: ProductsPage, columnId: string, rows: string[]) => {
    for (const [i, row] of rows.entries()) {
      await products
        .cell(row, columnId)
        .click({ position: { x: 4, y: 4 }, modifiers: i ? ['ControlOrMeta'] : [] })
    }
    await expect(products.table.locator(`td.${columnId}.selected`)).toHaveCount(rows.length)
  }

  const copyCell = async (products: ProductsPage, row: string, columnId: string, text: string) => {
    const page = products.page
    await products.cell(row, columnId).click({ position: { x: 4, y: 4 } })
    await page.keyboard.press('ControlOrMeta+c')
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(`${text}\n`)
  }

  const serverFolders = (api: AyonApi, projectName: string, shots: { id: string }[]) => () =>
    Promise.all(
      shots.map(async ({ id }) => {
        const folder = await api.getFolder(projectName, id)
        return {
          frameStart: folder.attrib.frameStart,
          own: folder.ownAttrib.includes('frameStart'),
          status: folder.status,
          tags: [...folder.tags].sort(),
        }
      }),
    )

  const versionStatuses = (api: AyonApi, projectName: string, shots: { versionId: string }[]) =>
    Promise.all(
      shots.map(async ({ versionId }) => (await api.getVersion(projectName, versionId)).status),
    )

  // the test browser presents itself as Windows (Desktop Chrome), so undo is Ctrl+Z on every host
  const undo = (page: Page) => page.keyboard.press('Control+z')
  const redo = (page: Page) => page.keyboard.press('Control+Shift+z')
  // keeps checking after a failed step, so one run shows the cell, the server and the reload
  const softExpect = expect.configure({ soft: true })
  // a cell's text without the usual wait, for polls that read the cell and the server together
  const cellText = async (products: ProductsPage, row: string, columnId: string) =>
    (await products
      .cell(row, columnId)
      .textContent({ timeout: 1_000 })
      .catch(() => null)) ?? ''

  // sh040 in sq010 (frames 990-1200) with one product, sh010 has its own frames 1001-1101
  const seedSh040 = async (api: AyonApi, projectName: string, attrib = {}) => {
    const { shots } = await seedShots(api, projectName)
    const sq010 = (await api.getFolder(projectName, shots[0].id)).parentId
    await api.updateFolder(projectName, sq010, { attrib: { frameEnd: 1200 } })
    await api.updateFolder(projectName, shots[0].id, { attrib: { frameEnd: 1101 } })
    const sh040 = await api.createFolder(projectName, {
      name: 'sh040',
      folderType: 'Shot',
      parentId: sq010,
      attrib,
    })
    const product = await api.createProduct(projectName, {
      folderId: sh040.id,
      name: 'render_sh040',
      productType: 'render',
    })
    await api.createVersion(projectName, { productId: product.id, version: 1 })
    await api.setWorkingViewColumns('versions', projectName, [
      'name',
      FRAME_START,
      FRAME_END,
      STATUS,
      TAGS,
    ])
    return { sh010: shots[0].row, sh040: { id: sh040.id, row: 'render_sh040 - v001' } }
  }

  // a folder's start and end frames on the server and in its row, and if the cells look inherited
  const frames =
    (
      api: AyonApi,
      projectName: string,
      products: ProductsPage,
      folder: { id: string; row: string },
    ) =>
    async () => {
      const { attrib, ownAttrib } = await api.getFolder(projectName, folder.id)
      const columns = [FRAME_START, FRAME_END]
      return {
        server: [attrib.frameStart, attrib.frameEnd],
        own: ['frameStart', 'frameEnd'].filter((name) => ownAttrib.includes(name)),
        cells: await Promise.all(columns.map((c) => cellText(products, folder.row, c))),
        inherited: await Promise.all(
          columns.map(
            async (c) => (await products.cell(folder.row, c).locator('.inherited').count()) > 0,
          ),
        ),
      }
    }
  const ownFrames = {
    server: [1001, 1101],
    own: ['frameStart', 'frameEnd'],
    cells: ['1001', '1101'],
    inherited: [false, false],
  }
  const sq010Frames = {
    server: [990, 1200],
    own: [],
    cells: ['990', '1200'],
    inherited: [true, true],
  }

  test('edit folder columns of several selected products in different folders at once', async ({
    page,
    api,
    projectName,
  }) => {
    const { shots, compRow } = await seedShots(api, projectName)
    const statusesBefore = await versionStatuses(api, projectName, shots)
    const products = await openProducts(page, projectName)
    for (const [i, { row }] of shots.entries())
      await expect(products.cell(row, FRAME_START)).toContainText(String(1001 + i))
    const rows = [...shots.map((s) => s.row), compRow]

    await selectCells(products, FRAME_START, rows)
    await page.keyboard.press('Enter')
    const input = products.table.locator(`td.${FRAME_START} input`)
    await expect(input).toBeFocused()
    await input.fill('1100')
    await input.press('Enter')
    for (const row of rows) await expect(products.cell(row, FRAME_START)).toContainText('1100')

    await selectCells(products, STATUS, rows)
    await page.keyboard.press('Enter')
    await page.locator('.options [data-value="Ready to start"]').first().click()
    for (const row of rows) await expect(products.cell(row, STATUS)).toContainText('Ready to start')

    // add rush to every folder and remove keep from every folder; sh010 keeps hero
    await selectCells(products, TAGS, rows)
    await page.keyboard.press('Enter')
    await page.locator('.options [data-value="rush"]').first().click()
    await page.locator('.options [data-value="keep"]').first().click()
    await page.keyboard.press('Escape')
    await expect(page.locator('.options')).toBeHidden()
    for (const row of rows) {
      await expect(products.cell(row, TAGS)).toContainText('rush')
      await expect(products.cell(row, TAGS)).not.toContainText('keep')
    }
    for (const row of [shots[0].row, compRow])
      await expect(products.cell(row, TAGS)).toContainText('hero')

    await expect.poll(serverFolders(api, projectName, shots)).toEqual([
      { frameStart: 1100, own: true, status: 'Ready to start', tags: ['hero', 'rush'] },
      { frameStart: 1100, own: true, status: 'Ready to start', tags: ['rush'] },
      { frameStart: 1100, own: true, status: 'Ready to start', tags: ['rush'] },
    ])
    expect(await versionStatuses(api, projectName, shots)).toEqual(statusesBefore)
  })

  test('clear folder columns of several selected products in different folders at once', async ({
    page,
    api,
    projectName,
  }) => {
    const { shots, compRow, plateRow } = await seedShots(api, projectName)
    const products = await openProducts(page, projectName)
    await expect(products.cell(shots[2].row, FRAME_START)).toContainText('1003')
    await expect(products.cell(plateRow, FRAME_START)).toHaveText('990')
    const [sh010, sh020, sh030] = shots.map((s) => s.row)

    // Delete leaves a status as it is, like on the product's own status column
    await selectCells(products, STATUS, [sh010, sh020])
    await page.keyboard.press('Delete')
    await selectCells(products, FRAME_START, [sh010, sh020])
    await page.keyboard.press('Delete')
    await selectCells(products, TAGS, [sh020, sh030])
    await page.keyboard.press('Delete')

    // cleared start frames show the value of sq010 straight away, also with a product of sq010 listed
    const expectCells = async () => {
      for (const [row, frameStart] of [
        [plateRow, '990'],
        [sh010, '990'],
        [compRow, '990'],
        [sh020, '990'],
        [sh030, '1003'],
      ])
        await expect(products.cell(row, FRAME_START)).toHaveText(frameStart)
      for (const row of [sh010, compRow, sh020])
        await expect(products.cell(row, STATUS)).toContainText('Not ready')
      for (const row of [sh010, compRow]) {
        await expect(products.cell(row, TAGS)).toContainText('hero')
        await expect(products.cell(row, TAGS)).toContainText('keep')
      }
      for (const row of [sh020, sh030])
        await expect(products.cell(row, TAGS)).not.toContainText(/hero|keep|rush/)
    }
    await expectCells()
    // a cleared start frame looks inherited like any other inherited value, an own one does not
    const rows = [plateRow, sh010, compRow, sh020, sh030]
    const inherited = () =>
      Promise.all(
        rows.map(async (row) => [
          row,
          (await products.cell(row, FRAME_START).locator('.inherited').count()) > 0,
        ]),
      )
    await softExpect
      .poll(inherited)
      .toEqual(rows.map((row) => [row, row !== plateRow && row !== sh030]))
    await expect.poll(serverFolders(api, projectName, shots)).toEqual([
      { frameStart: 990, own: false, status: 'Not ready', tags: ['hero', 'keep'] },
      { frameStart: 990, own: false, status: 'Not ready', tags: [] },
      { frameStart: 1003, own: true, status: 'In progress', tags: [] },
    ])
    await page.reload()
    await expectCells()
  })

  test('paste into folder columns of several selected products in different folders', async ({
    page,
    context,
    api,
    projectName,
  }) => {
    // copy and paste use navigator.clipboard; headless Chromium keeps its own clipboard per browser
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const { shots, compRow } = await seedShots(api, projectName)
    const statusesBefore = await versionStatuses(api, projectName, shots)
    const products = await openProducts(page, projectName)
    await expect(products.cell(shots[2].row, FRAME_START)).toContainText('1003')
    const [sh010, sh020, sh030] = shots.map((s) => s.row)

    await copyCell(products, sh010, FRAME_START, '1001')
    await selectCells(products, FRAME_START, [sh020, sh030])
    await page.keyboard.press('ControlOrMeta+v')
    for (const row of [sh010, sh020, sh030])
      await expect(products.cell(row, FRAME_START)).toHaveText('1001')

    // In progress is a folder and task status, not a version status
    await copyCell(products, sh030, STATUS, 'In progress')
    await selectCells(products, STATUS, [sh010, compRow, sh020])
    await page.keyboard.press('ControlOrMeta+v')
    for (const row of [sh010, compRow, sh020])
      await expect(products.cell(row, STATUS)).toContainText('In progress')

    // the start frame is stored as an integer, not as the pasted text
    await expect.poll(serverFolders(api, projectName, shots)).toEqual([
      { frameStart: 1001, own: true, status: 'In progress', tags: ['hero', 'keep'] },
      { frameStart: 1001, own: true, status: 'In progress', tags: ['keep'] },
      { frameStart: 1001, own: true, status: 'In progress', tags: ['keep'] },
    ])
    expect(await versionStatuses(api, projectName, shots)).toEqual(statusesBefore)
  })

  test('paste two folder attributes into a folder that inherits both makes both its own', async ({
    page,
    context,
    api,
    projectName,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    // sh010 has its own start and end frames, sh040 inherits both from sq010
    const { sh010, sh040 } = await seedSh040(api, projectName)
    const products = await openProducts(page, projectName)
    const sh040Row = sh040.row
    const inherited = () =>
      Promise.all(
        [FRAME_START, FRAME_END].map(
          async (columnId) =>
            (await products.cell(sh040Row, columnId).locator('.inherited').count()) > 0,
        ),
      )
    await expect(products.cell(sh040Row, FRAME_START)).toHaveText('990')
    await expect(products.cell(sh040Row, FRAME_END)).toHaveText('1200')
    await expect.poll(inherited).toEqual([true, true])

    await products.clickCell(sh010, FRAME_START)
    await products.clickCell(sh010, FRAME_END, { shift: true })
    await page.keyboard.press('ControlOrMeta+c')
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe('1001\t1101\n')
    await products.clickCell(sh040Row, FRAME_START)
    await products.clickCell(sh040Row, FRAME_END, { shift: true })
    await page.keyboard.press('ControlOrMeta+v')
    await expect(products.cell(sh040Row, FRAME_START)).toHaveText('1001')
    await expect(products.cell(sh040Row, FRAME_END)).toHaveText('1101')

    // straight away, without a reload: both cells hold the folder's own value, not an inherited one
    await softExpect.poll(inherited).toEqual([false, false])
    await expect
      .poll(async () => {
        const folder = await api.getFolder(projectName, sh040.id)
        return {
          frameStart: folder.attrib.frameStart,
          frameEnd: folder.attrib.frameEnd,
          own: ['frameStart', 'frameEnd'].filter((name) => folder.ownAttrib.includes(name)),
        }
      })
      .toEqual({ frameStart: 1001, frameEnd: 1101, own: ['frameStart', 'frameEnd'] })
  })

  test('undo a paste of two folder attributes brings back both inherited values', async ({
    page,
    context,
    api,
    projectName,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const { sh010, sh040 } = await seedSh040(api, projectName)
    const products = await openProducts(page, projectName)
    const sh040Frames = frames(api, projectName, products, sh040)
    await expect.poll(sh040Frames).toEqual(sq010Frames)

    await products.clickCell(sh010, FRAME_START)
    await products.clickCell(sh010, FRAME_END, { shift: true })
    await page.keyboard.press('ControlOrMeta+c')
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe('1001\t1101\n')
    await products.clickCell(sh040.row, FRAME_START)
    await products.clickCell(sh040.row, FRAME_END, { shift: true })
    await page.keyboard.press('ControlOrMeta+v')
    await expect.poll(sh040Frames).toEqual(ownFrames)
    await undo(page)

    // straight away, without a reload: both cells show the values of sq010 again and look inherited
    await softExpect.poll(sh040Frames).toEqual(sq010Frames)
    await page.reload()
    await expect.poll(sh040Frames).toEqual(sq010Frames)
  })

  test('redo a clear of two folder attributes inherits both again', async ({
    page,
    api,
    projectName,
  }) => {
    const { sh040 } = await seedSh040(api, projectName, { frameStart: 1001, frameEnd: 1101 })
    const products = await openProducts(page, projectName)
    const sh040Frames = frames(api, projectName, products, sh040)
    await expect.poll(sh040Frames).toEqual(ownFrames)

    await products.clickCell(sh040.row, FRAME_START)
    await products.clickCell(sh040.row, FRAME_END, { shift: true })
    await page.keyboard.press('Delete')
    await expect.poll(sh040Frames).toEqual(sq010Frames)
    await undo(page)
    await expect.poll(sh040Frames).toEqual(ownFrames)
    await redo(page)

    // straight away, without a reload: both cells show the values of sq010 again and look inherited
    await softExpect.poll(sh040Frames).toEqual(sq010Frames)
    await page.reload()
    await expect.poll(sh040Frames).toEqual(sq010Frames)
  })

  test('undo a folder attribute edit gives the folder its own value back', async ({
    page,
    api,
    projectName,
  }) => {
    const { shots } = await seedShots(api, projectName)
    const products = await openProducts(page, projectName)
    const sh020 = shots[1].row
    const sh020Folder = serverFolders(api, projectName, [shots[1]])
    await expect(products.cell(sh020, FRAME_START)).toHaveText('1002')

    await products.typeInCell(sh020, FRAME_START, '1010')
    // Enter starts editing the next row: leave that editor, so the undo goes to the table
    await page.keyboard.press('Escape')
    await expect(products.table.locator('td.editing')).toHaveCount(0)
    await expect(products.cell(sh020, FRAME_START)).toHaveText('1010')
    await expect
      .poll(sh020Folder)
      .toEqual([expect.objectContaining({ frameStart: 1010, own: true })])
    await products.clickCell(sh020, 'name')
    await undo(page)

    // sh020 has its own 1002 again, not the 990 of sq010, and the cell shows what the server has
    await softExpect
      .poll(async () => ({
        server: (await sh020Folder())[0],
        cell: await cellText(products, sh020, FRAME_START),
      }))
      .toEqual({ server: expect.objectContaining({ frameStart: 1002, own: true }), cell: '1002' })
    await page.reload()
    await expect(products.cell(sh020, FRAME_START)).toHaveText('1002')
  })

  test('undo a paste into folder tags gives the folder its tags back', async ({
    page,
    context,
    api,
    projectName,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const { shots } = await seedShots(api, projectName)
    const products = await openProducts(page, projectName)
    const [sh010, sh020] = shots.map((s) => s.row)
    const sh020Folder = serverFolders(api, projectName, [shots[1]])
    await expect(products.cell(sh020, TAGS)).toContainText('keep')

    await copyCell(products, sh010, TAGS, 'hero,keep')
    await products.clickCell(sh020, TAGS)
    await page.keyboard.press('ControlOrMeta+v')
    await expect(products.cell(sh020, TAGS)).toContainText('hero')
    await expect.poll(sh020Folder).toEqual([expect.objectContaining({ tags: ['hero', 'keep'] })])
    await undo(page)

    const sh020Tags = async () => {
      const text = await cellText(products, sh020, TAGS)
      return {
        server: (await sh020Folder())[0].tags,
        cell: ['hero', 'keep', 'rush'].filter((tag) => text.includes(tag)),
      }
    }
    await softExpect.poll(sh020Tags).toEqual({ server: ['keep'], cell: ['keep'] })
    await page.reload()
    await expect.poll(sh020Tags).toEqual({ server: ['keep'], cell: ['keep'] })
  })

  test('a multi-cell folder attribute edit made with Enter is one undo step', async ({
    page,
    api,
    projectName,
  }) => {
    const { shots } = await seedShots(api, projectName)
    // with the version's own status, for an edit made before the multi-cell edit
    await api.setWorkingViewColumns('versions', projectName, [
      'name',
      FRAME_START,
      STATUS,
      TAGS,
      'status',
    ])
    const products = await openProducts(page, projectName)
    const [sh010, sh020, sh030] = shots.map((s) => s.row)
    const edited = serverFolders(api, projectName, shots.slice(0, 2))
    const sh030Status = async () => (await versionStatuses(api, projectName, [shots[2]]))[0]
    const statusBefore = await sh030Status()
    await expect(products.cell(sh020, FRAME_START)).toHaveText('1002')

    await products.setEnumCell(sh030, 'status', 'Approved')
    await expect.poll(sh030Status).toBe('Approved')
    await selectCells(products, FRAME_START, [sh010, sh020])
    await page.keyboard.press('Enter')
    const input = products.table.locator(`td.${FRAME_START} input`)
    await expect(input).toBeFocused()
    await input.fill('1100')
    await input.press('Enter')
    await page.keyboard.press('Escape')
    await expect(products.table.locator('td.editing')).toHaveCount(0)
    await expect
      .poll(edited)
      .toEqual([
        expect.objectContaining({ frameStart: 1100 }),
        expect.objectContaining({ frameStart: 1100 }),
      ])
    await products.clickCell(sh030, 'name')

    // the first undo reverts both start frames, the second one the status edit made before
    await undo(page)
    await expect.poll(async () => (await edited()).some((f) => f.frameStart === 1100)).toBe(false)
    await undo(page)
    await expect(products.cell(sh030, 'status')).toContainText(statusBefore)
    await expect.poll(sh030Status).toBe(statusBefore)
  })

  test('undo right after clearing folder attributes brings the cleared values back', async ({
    page,
    api,
    projectName,
  }) => {
    const { shots } = await seedShots(api, projectName)
    // with the version's own status, for an edit made before the clear
    await api.setWorkingViewColumns('versions', projectName, [
      'name',
      FRAME_START,
      STATUS,
      TAGS,
      'status',
    ])
    const products = await openProducts(page, projectName)
    const [sh010, sh020, sh030] = shots.map((s) => s.row)
    const cleared = serverFolders(api, projectName, shots.slice(0, 2))
    const sh030Status = async () => (await versionStatuses(api, projectName, [shots[2]]))[0]
    await expect(products.cell(sh020, FRAME_START)).toHaveText('1002')

    await products.setEnumCell(sh030, 'status', 'Approved')
    await expect.poll(sh030Status).toBe('Approved')
    await selectCells(products, FRAME_START, [sh010, sh020])
    await page.keyboard.press('Delete')
    await expect(products.cell(sh010, FRAME_START)).toHaveText('990')
    await expect(products.cell(sh020, FRAME_START)).toHaveText('990')
    await expect
      .poll(cleared)
      .toEqual([
        expect.objectContaining({ frameStart: 990, own: false }),
        expect.objectContaining({ frameStart: 990, own: false }),
      ])
    await undo(page)

    // the clear is undone, the status edit made before it stays
    const state = async () => ({
      folders: await cleared(),
      versionStatus: await sh030Status(),
      cells: [
        await cellText(products, sh010, FRAME_START),
        await cellText(products, sh020, FRAME_START),
        await cellText(products, sh030, 'status'),
      ],
    })
    const undone = {
      folders: [
        expect.objectContaining({ frameStart: 1001, own: true }),
        expect.objectContaining({ frameStart: 1002, own: true }),
      ],
      versionStatus: 'Approved',
      cells: ['1001', '1002', expect.stringContaining('Approved')],
    }
    await softExpect.poll(state).toEqual(undone)
    await page.reload()
    await expect.poll(state).toEqual(undone)
  })
})

test.describe('versions', () => {
  test('change a version status from the table', async ({ page, api, projectName }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
    const v1 = await api.createVersion(projectName, { productId: render.id, version: 1 })
    const v2 = await api.createVersion(projectName, { productId: render.id, version: 2 })

    const products = new ProductsPage(page)
    await products.goto(projectName)
    await expect(products.row('renderMain - v002')).toBeVisible()

    await products.setEnumCell('renderMain - v002', 'status', 'Approved')

    await expect(products.cell('renderMain - v002', 'status')).toContainText('Approved')
    await expect
      .poll(async () => (await api.getVersion(projectName, v2.id)).status)
      .toBe('Approved')
    expect((await api.getVersion(projectName, v1.id)).status).not.toBe('Approved')
  })

  test('editing a grouped version refreshes in the background', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, {
      folderId: shot.id,
      name: 'renderMain',
      productType: 'render',
    })
    await api.createVersion(projectName, { productId: render.id, version: 1 })
    const v2 = await api.createVersion(projectName, { productId: render.id, version: 2 })
    // grouped by a field the edit does not change, so the row stays in its group
    await api.setWorkingViewSettings('versions', projectName, { groupBy: 'productType' })

    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.table
      .locator('tr.group-row')
      .filter({ hasText: /render/i })
      .locator('.expander')
      .click()
    await expect(products.row('renderMain - v002')).toBeVisible()

    // note if the version rows ever leave the table, e.g. replaced by loading placeholders
    await page.evaluate(() => {
      const w = window as any
      w.rowsLeftTable = false
      const check = () => {
        const rows = Array.from(document.querySelectorAll('tr'))
        if (!rows.some((row) => row.textContent?.includes('renderMain - v001')))
          w.rowsLeftTable = true
      }
      new MutationObserver(check).observe(document.body, { subtree: true, childList: true })
    })
    const refetch = page.waitForResponse(
      (res) =>
        res.url().includes('/graphql') && !!res.request().postData()?.includes('GetVersions('),
    )

    await products.setEnumCell('renderMain - v002', 'status', 'Approved')

    await expect
      .poll(async () => (await api.getVersion(projectName, v2.id)).status)
      .toBe('Approved')
    await refetch
    await expect(products.cell('renderMain - v002', 'status')).toContainText('Approved')
    await expect(products.row('renderMain - v001')).toBeVisible()
    expect(await page.evaluate(() => (window as any).rowsLeftTable)).toBe(false)
  })

  test('resetting the working view shows hidden columns and removes grouping', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
    await api.createVersion(projectName, { productId: render.id, version: 1 })
    const anim = await api.createProduct(projectName, { folderId: shot.id, name: 'animMain' })
    await api.createVersion(projectName, { productId: anim.id, version: 1 })
    // FLAG: a new working view and a reset copy the studio default view when the server has one
    await api.setWorkingViewSettings('versions', projectName, {})
    await page.route('**/api/views/versions/base*', (route) =>
      route.fulfill({ status: 404, json: { code: 404, detail: 'Base view not found' } }),
    )
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await expect(products.columnHeader('status')).toBeVisible()

    await products.columnMenu('status', 'Hide column')
    await products.groupBy('Status')
    await expect(products.columnHeader('status')).toBeHidden()
    await expect(products.groupRows().first()).toBeVisible()
    await expect
      .poll(async () => (await api.getWorkingViewSettings('versions', projectName))?.groupBy)
      .toBe('status')

    await products.resetWorkingView()

    await expect(products.columnHeader('status')).toBeVisible()
    await expect(products.groupRows()).toHaveCount(0)
    await expect
      .poll(async () =>
        (await products.table.getByRole('row').allTextContents())
          .map((text) => text.match(/(anim|render)Main - v\d{3}/)?.[0])
          .filter(Boolean),
      )
      .toEqual(['animMain - v001', 'renderMain - v001'])
  })

  test('edit a version description from the table', async ({ page, api, projectName }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
    const v1 = await api.createVersion(projectName, {
      productId: render.id,
      version: 1,
      attrib: { comment: 'Published from Nuke' },
    })
    await api.setWorkingViewColumns('versions', projectName, [
      'name',
      'attrib_description',
      'attrib_comment',
    ])

    const products = new ProductsPage(page)
    await products.goto(projectName)
    const comment = products.cell('renderMain - v001', 'attrib_comment')
    await expect(comment).toContainText('Published from Nuke')
    // text cells edit in a markdown editor that opens in a popover outside the cell
    const editor = page.locator('.md-content[contenteditable="true"]')

    const description = products.cell('renderMain - v001', 'attrib_description')
    await description.dblclick()
    await expect(editor).toBeFocused()
    await page.keyboard.type('Warmer grade for the client')
    await page.keyboard.press('Enter')

    await expect(description).toContainText('Warmer grade for the client')
    await expect
      .poll(async () => (await api.getVersion(projectName, v1.id)).attrib.description)
      .toBe('Warmer grade for the client')
    await expect(comment).toContainText('Published from Nuke')
  })

  test('a link written between other words in a text attribute opens in a new tab', async ({
    page,
    api,
    projectName,
  }) => {
    const url = 'https://example.com/review/42'
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const render = await api.createProduct(projectName, { folderId: shot.id, name: 'renderMain' })
    await api.createVersion(projectName, {
      productId: render.id,
      version: 1,
      attrib: { comment: `Notes: ${url} from the review` },
    })
    await api.setWorkingViewColumns('versions', projectName, ['name', 'attrib_comment'])
    await page.context().route(`${url}**`, (route) => route.fulfill({ body: 'review notes' }))

    const products = new ProductsPage(page)
    await products.goto(projectName)
    const link = products.cell('renderMain - v001', 'attrib_comment').getByRole('link')

    await expect(link).toBeVisible()
    await expect(link).toHaveAttribute('target', '_blank')
    const [tab] = await Promise.all([page.context().waitForEvent('page'), link.click()])
    await expect(tab).toHaveURL(url)
  })
})
