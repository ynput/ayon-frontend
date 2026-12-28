import { Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { ListsPage } from '../pages/ListsPage'
import { AyonApi } from '../support/api'
import { seedShots, shotRows } from '../support/folderAttributes'

const DURATION = 'folder_attrib_duration'
const COMPLEXITY = 'folder_attrib_complexity'
const FRAME_START = 'folder_attrib_frameStart'

const COLUMNS = [
  ...['name', DURATION, COMPLEXITY, FRAME_START, 'attrib_frameStart'].map((name) => ({
    name,
    visible: true,
  })),
  ...['status', 'tags'].map((name) => ({ name, visible: false })),
]

// wide enough to mount every column: the table only renders the columns on screen
test.use({ viewport: { width: 1920, height: 1000 } })

type ListType = 'task' | 'version'
const LIST_TYPES: ListType[] = ['version', 'task']

const seedList = async (api: AyonApi, projectName: string, entityType: ListType) => {
  const shots = await seedShots(api, projectName)
  const listId = await api.createEntityList(projectName, { label: 'Cut order', entityType })
  // list order: a, b, c, d
  for (const shot of Object.values(shots)) {
    const entityId = entityType === 'task' ? shot.taskId : shot.versionId
    await api.addEntityListItem(projectName, listId, entityId)
  }
  return shots
}

const openList = async (
  { page, api, projectName }: { page: Page; api: AyonApi; projectName: string },
  settings: Record<string, unknown> = {},
) => {
  await api.setWorkingViewSettings('lists', projectName, { columns: COLUMNS, ...settings })
  const lists = new ListsPage(page)
  await lists.goto(projectName)
  await lists.openList('Cut order')
  return lists
}

for (const entityType of LIST_TYPES) {
  test.describe(`${entityType} list folder attribute columns`, () => {
    // ascending puts the folder without a value last, descending first
    const orders: [string, string[], string][] = [
      ['a number, ascending', [DURATION], 'bdac'],
      ['a number, descending', [`-${DURATION}`], 'cadb'],
      // by the order of the options (easy, medium, hard), not by their names
      ['an enum, ascending', [COMPLEXITY], 'dabc'],
      ['an enum, descending', [`-${COMPLEXITY}`], 'cbad'],
      // sh_c inherits the project's frameStart (1001), the lowest
      ['an attribute the items have too, ascending', [FRAME_START], 'cbda'],
      ['the items own attribute, ascending', ['attrib_frameStart'], 'acdb'],
    ]

    for (const [title, sortBy, order] of orders) {
      test(`a ${entityType} list is sorted by ${title}`, async ({ page, api, projectName }) => {
        await seedList(api, projectName, entityType)

        const lists = await openList({ page, api, projectName }, { sortBy })

        await expect(lists.itemNameCells()).toHaveText(shotRows(order))
      })
    }

    test(`a ${entityType} list shows the folders' values`, async ({ page, api, projectName }) => {
      await seedList(api, projectName, entityType)

      const lists = await openList({ page, api, projectName })

      await expect(lists.itemNameCells()).toHaveText(shotRows('abcd'))
      await expect(lists.itemCell('sh_a/', DURATION)).toHaveText('30')
      await expect(lists.itemCell('sh_a/', COMPLEXITY)).toHaveText('Medium')
      await expect(lists.itemCell('sh_a/', FRAME_START)).toHaveText('1300')
      await expect(lists.itemCell('sh_a/', 'attrib_frameStart')).toHaveText('10')
      await expect(lists.itemCell('sh_c/', DURATION)).toHaveText('')
      // inherited from the project
      await expect(lists.itemCell('sh_c/', FRAME_START)).toHaveText('1001')
    })

    test(`a ${entityType} list is sorted from the folder attribute's column header`, async ({
      page,
      api,
      projectName,
    }) => {
      await seedList(api, projectName, entityType)
      const lists = await openList({ page, api, projectName })
      const savedSort = async () => (await api.getWorkingViewSettings('lists', projectName))?.sortBy

      await lists.itemColumnMenu(DURATION, 'Sort ascending')
      await expect(lists.itemNameCells()).toHaveText(shotRows('bdac'))
      await expect.poll(savedSort).toEqual([DURATION])

      await lists.itemColumnMenu(DURATION, 'Sort descending')
      await expect(lists.itemNameCells()).toHaveText(shotRows('cadb'))
      await expect.poll(savedSort).toEqual([`-${DURATION}`])

      await lists.toggleItemSort(COMPLEXITY)
      await expect(lists.itemNameCells()).toHaveText(shotRows('dabc'))
      await expect.poll(savedSort).toEqual([COMPLEXITY])
    })

    test(`a ${entityType} list is sorted by a folder attribute from the sort settings`, async ({
      page,
      api,
      projectName,
    }) => {
      await seedList(api, projectName, entityType)
      const lists = await openList({ page, api, projectName })

      await lists.openSortSettings()
      await expect(lists.availableSortKey(DURATION)).toHaveText(/Folder Duration/)
      await expect(lists.availableSortKey(FRAME_START)).toHaveText(/Folder Start frame/)
      await lists.addSortKey(DURATION)
      await expect(lists.itemNameCells()).toHaveText(shotRows('bdac'))

      await lists.flipSortKey(DURATION)
      await expect(lists.itemNameCells()).toHaveText(shotRows('cadb'))
      await expect
        .poll(async () => (await api.getWorkingViewSettings('lists', projectName))?.sortBy)
        .toEqual([`-${DURATION}`])
    })

    test(`a ${entityType} list's folder attribute cells are read only`, async ({
      page,
      api,
      projectName,
    }) => {
      const shots = await seedList(api, projectName, entityType)
      const lists = await openList({ page, api, projectName })
      const editor = page.locator('td.editing')

      // the item's own attribute opens an editor
      await lists.itemCell('sh_a/', 'attrib_frameStart').dblclick()
      await expect(editor).toHaveCount(1)
      await page.keyboard.press('Escape')
      await expect(editor).toHaveCount(0)

      for (const columnId of [DURATION, COMPLEXITY, FRAME_START]) {
        const cell = lists.itemCell('sh_a/', columnId)
        await cell.dblclick()
        await expect(cell).toHaveClass(/selected/)
        await expect(editor).toHaveCount(0)
        await expect(cell.locator('input')).toHaveCount(0)
        await expect(page.locator('.options')).toHaveCount(0)
        // typing over a selected cell would start editing an editable one
        await page.keyboard.type('77')
        await page.keyboard.press('Enter')
        await page.keyboard.press('Escape')
      }

      await expect(lists.itemCell('sh_a/', DURATION)).toHaveText('30')
      const folder = await api.getFolder(projectName, shots.a.folderId)
      expect(folder.attrib).toMatchObject({ duration: 30, complexity: 'medium', frameStart: 1300 })
    })
  })
}
