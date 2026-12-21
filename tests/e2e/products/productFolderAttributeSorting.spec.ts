import { expect, test } from '../fixtures'
import { ProductsPage } from '../pages/ProductsPage'
import { seedShots, shotRows } from '../support/folderAttributes'

const DURATION = 'folder_attrib_duration'
const COMPLEXITY = 'folder_attrib_complexity'
const FRAME_START = 'folder_attrib_frameStart'

const COLUMNS = ['name', DURATION, COMPLEXITY, FRAME_START].map((name) => ({ name, visible: true }))

// wide enough to mount every column: the table only renders the columns on screen
test.use({ viewport: { width: 1920, height: 1000 } })

const modes: [string, Record<string, unknown>][] = [
  ['version', {}],
  ['product', { showProducts: true }],
]

for (const [mode, modeSettings] of modes) {
  test.describe(`${mode} list folder attribute columns`, () => {
    // ascending puts the folder without a value last, descending first
    const orders: [string, string[], string][] = [
      ['a number, ascending', [DURATION], 'bdac'],
      ['a number, descending', [`-${DURATION}`], 'cadb'],
      // by the order of the options (easy, medium, hard), not by their names
      ['an enum, ascending', [COMPLEXITY], 'dabc'],
      // sh_c inherits the project's frameStart (1001), the lowest
      ['an inherited attribute, ascending', [FRAME_START], 'cbda'],
    ]

    for (const [title, sortBy, order] of orders) {
      test(`the ${mode} list is sorted by a folder attribute: ${title}`, async ({
        page,
        api,
        projectName,
      }) => {
        await seedShots(api, projectName)
        await api.setWorkingViewSettings('versions', projectName, {
          columns: COLUMNS,
          sortBy,
          ...modeSettings,
        })
        const products = new ProductsPage(page)

        await products.goto(projectName)

        await expect(products.nameCells()).toHaveText(shotRows(order))
      })
    }

    test(`the ${mode} list is sorted from the folder attribute's column header`, async ({
      page,
      api,
      projectName,
    }) => {
      await seedShots(api, projectName)
      await api.setWorkingViewSettings('versions', projectName, {
        columns: COLUMNS,
        ...modeSettings,
      })
      const products = new ProductsPage(page)
      await products.goto(projectName)
      const savedSort = async () =>
        (await api.getWorkingViewSettings('versions', projectName))?.sortBy
      await expect(products.nameCells()).toHaveCount(4)
      await expect(products.cell('p_a', DURATION)).toHaveText('30')
      await expect(products.cell('p_c', FRAME_START)).toHaveText('1001')

      await products.columnMenu(DURATION, 'Sort ascending')
      await expect(products.nameCells()).toHaveText(shotRows('bdac'))
      await expect.poll(savedSort).toEqual([DURATION])

      await products.columnMenu(DURATION, 'Sort descending')
      await expect(products.nameCells()).toHaveText(shotRows('cadb'))
      await expect.poll(savedSort).toEqual([`-${DURATION}`])

      await products.toggleSort(COMPLEXITY)
      await expect(products.nameCells()).toHaveText(shotRows('dabc'))
      await expect.poll(savedSort).toEqual([COMPLEXITY])
    })

    test(`the ${mode} list is sorted by a folder attribute from the sort settings`, async ({
      page,
      api,
      projectName,
    }) => {
      await seedShots(api, projectName)
      await api.setWorkingViewSettings('versions', projectName, {
        columns: COLUMNS,
        ...modeSettings,
      })
      const products = new ProductsPage(page)
      await products.goto(projectName)
      await expect(products.nameCells()).toHaveCount(4)

      await products.openSortSettings()
      await expect(products.availableSortKey(FRAME_START)).toHaveText(/Folder Start frame/)
      await expect(products.availableSortKey(DURATION)).toHaveText(/Folder Duration/)
      await products.addSortKey(DURATION)
      await expect(products.nameCells()).toHaveText(shotRows('bdac'))

      await products.flipSortKey(DURATION)
      await expect(products.nameCells()).toHaveText(shotRows('cadb'))
      await expect
        .poll(async () => (await api.getWorkingViewSettings('versions', projectName))?.sortBy)
        .toEqual([`-${DURATION}`])
    })
  })
}
