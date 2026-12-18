import { expect, test } from '../fixtures'
import { ListsPage } from '../pages/ListsPage'
import { AyonApi } from '../support/api'
import { watchPageHealth } from '../support/pageHealth'

// in list order; product names, product types and task types each sort differently
const VERSIONS = [
  { key: 'a', product: 'charlie', productType: 'render', taskType: 'Animation' },
  { key: 'b', product: 'alpha', productType: 'plate', taskType: 'Lighting' },
  { key: 'c', product: 'delta', productType: 'image', taskType: 'Compositing' },
  { key: 'd', product: 'bravo', productType: 'model', taskType: 'Modeling' },
]

const rows = (order: string) =>
  order.split('').map((key) => new RegExp(VERSIONS.find((version) => version.key === key)!.product))

/** A review session with the sorting the Review player saves on it (the list's `data.sorting`) */
const seedReviewSession = async (
  api: AyonApi,
  projectName: string,
  sorting: { property: string; order: boolean },
) => {
  const listId = await api.createEntityList(projectName, {
    label: 'Dailies',
    entityType: 'version',
    entityListType: 'review-session',
  })
  for (const { key, product, productType, taskType } of VERSIONS) {
    const folder = await api.createFolder(projectName, { name: `sh_${key}`, folderType: 'Shot' })
    const task = await api.createTask(projectName, {
      folderId: folder.id,
      name: `task_${key}`,
      taskType,
    })
    const { id: productId } = await api.createProduct(projectName, {
      folderId: folder.id,
      name: product,
      productType,
    })
    const version = await api.createVersion(projectName, { productId, taskId: task.id })
    await api.addEntityListItem(projectName, listId, version.id)
  }
  await api.updateEntityList(projectName, listId, { data: { sorting } })
  await api.setWorkingViewSettings('reviews', projectName, { displayStyle: 'table' })
}

test.describe('review session table sorting', () => {
  const sortings: [string, string, boolean, string][] = [
    ['product name', 'product', false, 'bdac'],
    ['product name, descending', 'product', true, 'cadb'],
    ['product type', 'productType', false, 'cdba'],
    ['product type, descending', 'productType', true, 'abdc'],
    ['task type', 'taskType', false, 'acbd'],
    ['task type, descending', 'taskType', true, 'dbca'],
  ]

  for (const [title, property, order, expected] of sortings) {
    test(`the table of a review session sorted by ${title} is in that order`, async ({
      page,
      api,
      projectName,
    }) => {
      await seedReviewSession(api, projectName, { property, order })
      const health = watchPageHealth(page)
      const lists = new ListsPage(page)
      await lists.goto(projectName, 'reviews')

      await lists.openList('Dailies')

      await expect(lists.itemNameCells()).toHaveText(rows(expected))
      await health.expectHealthy()
    })
  }

  test('the table of a review session sorted by task keeps the rows of a task together', async ({
    page,
    api,
    projectName,
  }) => {
    const listId = await api.createEntityList(projectName, {
      label: 'Dailies',
      entityType: 'version',
      entityListType: 'review-session',
    })
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const tasks = [
      await api.createTask(projectName, { folderId: folder.id, name: 'comp' }),
      await api.createTask(projectName, { folderId: folder.id, name: 'anim' }),
    ]
    // list order alternates between the two tasks
    for (const [index, name] of ['p1', 'p2', 'p3', 'p4'].entries()) {
      const product = await api.createProduct(projectName, { folderId: folder.id, name })
      const version = await api.createVersion(projectName, {
        productId: product.id,
        taskId: tasks[index % 2].id,
      })
      await api.addEntityListItem(projectName, listId, version.id)
    }
    await api.updateEntityList(projectName, listId, {
      data: { sorting: { property: 'task', order: false } },
    })
    await api.setWorkingViewSettings('reviews', projectName, { displayStyle: 'table' })
    const health = watchPageHealth(page)
    const lists = new ListsPage(page)
    await lists.goto(projectName, 'reviews')

    await lists.openList('Dailies')

    await expect(lists.itemNameCells()).toHaveCount(4)
    const order = (await lists.itemNameCells().allInnerTexts()).map(
      (text) => text.match(/p[1-4]/)?.[0],
    )
    // p1 and p3 are comp's, p2 and p4 are anim's
    expect([
      ['p1', 'p3', 'p2', 'p4'],
      ['p2', 'p4', 'p1', 'p3'],
    ]).toContainEqual(order)
    await health.expectHealthy()
  })
})
