import { expect, test } from '../fixtures'
import { ListsPage } from '../pages/ListsPage'
import { seedShots, shotRows } from '../support/folderAttributes'
import { watchPageHealth } from '../support/pageHealth'

// The Review player's "Folder attributes" sort options save `folder_attrib_<name>` on the session;
// its Table view sorts by the shots' attribute on the server. The shot without a value goes last.
test.describe('review session table sorted by a folder attribute', () => {
  const sortings: [string, boolean, string][] = [
    ['ascending', false, 'bdac'],
    ['descending', true, 'cadb'],
  ]

  for (const [title, order, expected] of sortings) {
    test(`the table of a review session sorted by a folder attribute, ${title}, is in that order`, async ({
      page,
      api,
      projectName,
    }) => {
      const shots = await seedShots(api, projectName)
      const listId = await api.createEntityList(projectName, {
        label: 'Dailies',
        entityType: 'version',
        entityListType: 'review-session',
      })
      for (const { versionId } of Object.values(shots)) {
        await api.addEntityListItem(projectName, listId, versionId)
      }
      await api.updateEntityList(projectName, listId, {
        data: { sorting: { property: 'folder_attrib_duration', order } },
      })
      await api.setWorkingViewSettings('reviews', projectName, { displayStyle: 'table' })
      const health = watchPageHealth(page)
      const lists = new ListsPage(page)
      await lists.goto(projectName, 'reviews')

      await lists.openList('Dailies')

      await expect(lists.itemNameCells()).toHaveText(shotRows(expected))
      await health.expectHealthy()
    })
  }
})
