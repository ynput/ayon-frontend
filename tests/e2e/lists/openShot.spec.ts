import { menuItem } from '@ynput/ayon-e2e'
import { DetailsPanel } from '../pages/DetailsPanel'
import { expect, test } from '../fixtures'
import { ListsPage } from '../pages/ListsPage'
import { ProductsPage } from '../pages/ProductsPage'
import { HierarchySlicer } from '../pages/HierarchySlicer'
import { seedShots, shotRows } from '../support/folderAttributes'

for (const [destination, sliceType] of [
  ['products', 'entityList'],
  ['overview', 'hierarchy'],
]) {
  test(`open a review shot in ${destination} with the ${sliceType} slicer`, async ({
    page,
    api,
    projectName,
  }) => {
    const shots = await seedShots(api, projectName)
    const id = await api.createEntityList(projectName, {
      label: 'Dailies',
      entityType: 'version',
      entityListType: 'review-session',
    })
    await api.addEntityListItem(projectName, id, shots.b.versionId)
    await api.setWorkingViewSettings('reviews', projectName, { displayStyle: 'table' })
    await api.setWorkingViewSettings(
      destination === 'products' ? 'versions' : 'overview',
      projectName,
      { sliceType, sliceTypes: [sliceType] },
    )
    const lists = new ListsPage(page)
    await lists.goto(projectName, 'reviews')
    await lists.openList('Dailies')
    await lists.itemNameCells().first().click({ button: 'right' })
    await menuItem(page, 'Open in ' + destination).click()
    await expect(page).toHaveURL(new RegExp('/' + destination + '[?]'))
    await expect(new HierarchySlicer(page).row('sh_b').locator('.selected').first()).toBeVisible()
    if (destination === 'products')
      await expect(new ProductsPage(page).nameCells()).toHaveText(shotRows('b'))
  })
}

for (const review of [true, false]) {
  test(`the displayed folder opens details on click and Products on double-click in ${
    review ? 'Review' : 'folder lists'
  }`, async ({ page, api, projectName }) => {
    const view = review ? 'reviews' : 'lists'
    const shots = await seedShots(api, projectName)
    const child = review
      ? undefined
      : await api.createFolder(projectName, {
          name: 'child',
          folderType: 'Folder',
          parentId: shots.b.folderId,
        })
    const id = await api.createEntityList(projectName, {
      label: 'Dailies',
      entityType: review ? 'version' : 'folder',
      ...(review ? { entityListType: 'review-session' as const } : {}),
    })
    await api.addEntityListItem(projectName, id, child?.id ?? shots.b.versionId)
    await api.setWorkingViewSettings(view, projectName, {
      displayStyle: 'table',
      columns: ['name', 'folder_entity'].map((name) => ({ name, visible: true })),
    })
    const lists = new ListsPage(page)
    await lists.goto(projectName, view)
    await lists.openList('Dailies')
    const name = lists.itemCell(review ? 'p_b' : 'child', 'folder_entity').getByText('sh_b')
    await name.click()
    await new DetailsPanel(page).expectOpenFor('sh_b')
    await name.dblclick()
    await expect(page).toHaveURL(/\/products[?]/)
    await expect(new ProductsPage(page).nameCells()).toHaveText(shotRows('b'))
  })
}
