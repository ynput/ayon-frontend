import { expect, test } from '../fixtures'
import { hasPowerpack, ListsPage } from '../pages/ListsPage'
import { OverviewPage } from '../pages/OverviewPage'
import { confirmDialog, dialog, menuItem } from '@ynput/ayon-e2e'
import { answerConfirm, expectConfirm, recordChanges } from '../support/confirm'

test.describe('list folders', () => {
  test.beforeEach(async ({ api }) => {
    test.skip(!(await hasPowerpack(api)), 'list folders need the powerpack addon')
  })

  test('create a folder for the selected lists', async ({ page, api, projectName }) => {
    const mondayId = await api.createEntityList(projectName, { label: 'Monday picks' })
    const tuesdayId = await api.createEntityList(projectName, { label: 'Tuesday picks' })
    await api.createEntityList(projectName, { label: 'Client notes' })
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.selectListRow('Monday picks')
    await lists.selectListRow('Tuesday picks', { add: true })

    await lists.headerMenu('Create folder')
    await lists.submitFolderDialog('Dailies', 'Create Folder for 2 Lists')

    await expect(lists.listRow('Dailies')).toBeVisible()
    await expect
      .poll(() => api.listEntityListFolders(projectName))
      .toEqual([{ id: expect.any(String), label: 'Dailies', parentId: null }])
    const [folder] = await api.listEntityListFolders(projectName)
    await expect
      .poll(async () =>
        Promise.all(
          [mondayId, tuesdayId].map(
            async (id) => (await api.getEntityList(projectName, id)).entityListFolderId,
          ),
        ),
      )
      .toEqual([folder.id, folder.id])
    await lists.setFolderExpanded('Dailies', false)
    await expect(lists.listRow('Monday picks')).toBeHidden()
    await expect(lists.listRow('Tuesday picks')).toBeHidden()
    await expect(lists.listRow('Client notes')).toBeVisible()
  })

  test('create a folder from the menu of a list that is not selected', async ({
    page,
    api,
    projectName,
  }) => {
    const mondayId = await api.createEntityList(projectName, { label: 'Monday picks' })
    const tuesdayId = await api.createEntityList(projectName, { label: 'Tuesday picks' })
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.selectListRow('Monday picks')

    await lists.listRow('Tuesday picks').click({ button: 'right' })

    await expect(menuItem(page, 'Create folder')).toBeVisible()
    await expect(lists.listRow('Monday picks').locator('.selected')).toBeVisible()
    await expect(lists.listRow('Tuesday picks').locator('.selected')).toBeHidden()

    await menuItem(page, 'Create folder').click()
    await lists.submitFolderDialog('Dailies')

    await expect.poll(async () => (await api.listEntityListFolders(projectName)).length).toBe(1)
    const [folder] = await api.listEntityListFolders(projectName)
    await expect
      .poll(async () => (await api.getEntityList(projectName, tuesdayId)).entityListFolderId)
      .toBe(folder.id)
    expect((await api.getEntityList(projectName, mondayId)).entityListFolderId).toBeFalsy()
    await expect(lists.listRow('Dailies')).toBeVisible()
    await expect(lists.listRow('Monday picks').locator('.selected')).toBeVisible()
    await expect(lists.listRow('Tuesday picks').locator('.selected')).toBeHidden()
  })

  test('move a list into a folder', async ({ page, api, projectName }) => {
    const folderId = await api.createEntityListFolder(projectName, { label: 'Dailies' })
    const listId = await api.createEntityList(projectName, { label: 'Monday picks' })
    await api.createEntityList(projectName, { label: 'Client notes' })
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await expect(lists.listRow('Monday picks')).toBeVisible()

    await lists.rowMenu('Monday picks', 'Move list')
    await lists.moveTo('Dailies')

    await expect
      .poll(async () => (await api.getEntityList(projectName, listId)).entityListFolderId)
      .toBe(folderId)
    await lists.setFolderExpanded('Dailies', true)
    await expect(lists.listRow('Monday picks')).toBeVisible()
    await lists.setFolderExpanded('Dailies', false)
    await expect(lists.listRow('Monday picks')).toBeHidden()
    await expect(lists.listRow('Client notes')).toBeVisible()
  })

  test('create a subfolder', async ({ page, api, projectName }) => {
    const parentId = await api.createEntityListFolder(projectName, { label: 'Season 1' })
    const lists = new ListsPage(page)
    await lists.goto(projectName)

    await lists.rowMenu('Season 1', 'Create subfolder')
    await lists.submitFolderDialog('Episode 101', 'Create Folder in: Season 1')

    await expect(lists.listRow('Episode 101')).toBeVisible()
    await expect
      .poll(async () =>
        (await api.listEntityListFolders(projectName)).map((f) => [f.label, f.parentId]),
      )
      .toEqual(expect.arrayContaining([['Episode 101', parentId]]))
  })

  test('move a folder into another folder', async ({ page, api, projectName }) => {
    const seasonId = await api.createEntityListFolder(projectName, { label: 'Season 1' })
    const episodeId = await api.createEntityListFolder(projectName, { label: 'Episode 101' })
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await expect(lists.listRow('Episode 101')).toBeVisible()

    await lists.rowMenu('Episode 101', 'Move folder')
    await lists.moveTo('Season 1')

    await expect
      .poll(
        async () =>
          (await api.listEntityListFolders(projectName)).find((f) => f.id === episodeId)?.parentId,
      )
      .toBe(seasonId)
    await lists.setFolderExpanded('Season 1', false)
    await expect(lists.listRow('Episode 101')).toBeHidden()
  })

  test('create a list inside a folder', async ({ page, api, projectName }) => {
    const folderId = await api.createEntityListFolder(projectName, { label: 'Dailies' })
    const lists = new ListsPage(page)
    await lists.goto(projectName)

    await lists.rowMenu('Dailies', 'Create list')
    await lists.submitNewListDialog({ label: 'Monday picks' })

    await expect(lists.listRow('Dailies')).toContainText('1')
    await lists.setFolderExpanded('Dailies', true)
    await expect(lists.listRow('Monday picks')).toBeVisible()
    await expect
      .poll(async () => {
        const [list] = await api.listEntityLists(projectName)
        return list && (await api.getEntityList(projectName, list.id)).entityListFolderId
      })
      .toBe(folderId)
  })

  test('create a list in a folder while adding items to it', async ({ page, api, projectName }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    await api.createEntityListFolder(projectName, { label: 'Dailies' })
    const clientId = await api.createEntityListFolder(projectName, { label: 'Client' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)

    await overview.selectRow('sh010')
    await overview.nameCell('sh010').click({ button: 'right' })
    await menuItem(page, 'Add to list').click()
    const addDialog = dialog(page, 'Add to list')
    await addDialog.getByRole('row').filter({ hasText: 'Dailies' }).click()
    await addDialog.getByRole('button', { name: 'add', exact: true }).click()

    const newList = dialog(page, 'Create New List')
    const folderField = newList.locator('#entityListFolderId')
    await expect(folderField).toContainText('Dailies')
    await folderField.getByRole('button').first().click()
    await page.locator(`.options [data-value="${clientId}"]`).click()
    await expect(folderField).toContainText('Client')
    await newList.getByLabel('List label').fill('Hero shots')
    await newList.getByRole('button', { name: 'Create list' }).click()
    await expect(newList).toBeHidden()

    await expect
      .poll(async () => {
        const [list] = await api.listEntityLists(projectName)
        if (!list) return null
        const { label, entityListFolderId } = await api.getEntityList(projectName, list.id)
        return { label, entityListFolderId, entityIds: list.entityIds }
      })
      .toEqual({ label: 'Hero shots', entityListFolderId: clientId, entityIds: [shot.id] })
  })

  test('Shift+Enter creates another list in the same folder', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const dailiesId = await api.createEntityListFolder(projectName, { label: 'Dailies' })
    const overview = new OverviewPage(page)
    await overview.goto(projectName)

    await overview.selectRow('sh010')
    await overview.nameCell('sh010').click({ button: 'right' })
    await menuItem(page, 'Add to list').click()
    const addDialog = dialog(page, 'Add to list')
    await addDialog.getByRole('row').filter({ hasText: 'Dailies' }).click()
    await addDialog.getByRole('button', { name: 'add', exact: true }).click()

    const newList = dialog(page, 'Create New List')
    const folderField = newList.locator('#entityListFolderId')
    await expect(folderField).toContainText('Dailies')
    const label = newList.getByLabel('List label')
    await label.fill('Monday picks')
    await label.press('Shift+Enter')

    await expect(label).toHaveValue(/^List /)
    await expect(folderField).toContainText('Dailies')
    await label.fill('Tuesday picks')
    await label.press('Shift+Enter')
    await expect(label).toHaveValue(/^List /)
    await newList.getByRole('button', { name: 'Cancel' }).click()
    await expect(newList).toBeHidden()

    await expect
      .poll(async () =>
        (
          await Promise.all(
            (
              await api.listEntityLists(projectName)
            ).map(async (l) => [
              l.label,
              (await api.getEntityList(projectName, l.id)).entityListFolderId,
              l.entityIds,
            ]),
          )
        ).sort(),
      )
      .toEqual([
        ['Monday picks', dailiesId, [shot.id]],
        ['Tuesday picks', dailiesId, [shot.id]],
      ])
  })

  test('search finds lists inside collapsed folders', async ({ page, api, projectName }) => {
    const folderId = await api.createEntityListFolder(projectName, { label: 'Dailies' })
    const listId = await api.createEntityList(projectName, { label: 'Monday picks' })
    await api.updateEntityList(projectName, listId, { entityListFolderId: folderId })
    await api.createEntityList(projectName, { label: 'Client notes' })
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await expect(lists.listRow('Client notes')).toBeVisible()
    await expect(lists.folderExpander('Dailies')).toHaveText('chevron_right')

    await lists.search('Monday')

    await expect(lists.listRow('Monday picks')).toBeVisible()
    await expect(lists.listRow('Client notes')).toBeHidden()
  })

  test('rename a folder', async ({ page, api, projectName }) => {
    const folderId = await api.createEntityListFolder(projectName, { label: 'Dailies' })
    const lists = new ListsPage(page)
    await lists.goto(projectName)

    await lists.rowMenu('Dailies', 'Rename folder')
    const input = page.getByRole('row').getByRole('textbox')
    await expect(input).toBeFocused()
    await input.fill('Dailies archive')
    await input.press('Enter')

    await expect(lists.listRow('Dailies archive')).toBeVisible()
    await expect
      .poll(async () => (await api.listEntityListFolders(projectName)).map((f) => [f.id, f.label]))
      .toEqual([[folderId, 'Dailies archive']])
  })

  test('deleting a folder keeps its lists', async ({ page, api, projectName }) => {
    const folderId = await api.createEntityListFolder(projectName, { label: 'Dailies' })
    const listId = await api.createEntityList(projectName, { label: 'Monday picks' })
    await api.updateEntityList(projectName, listId, { entityListFolderId: folderId })
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await expect(lists.listRow('Dailies')).toBeVisible()

    const changes = recordChanges(page, /^DELETE /)
    await lists.rowMenu('Dailies', 'Delete (folder only)')
    await expectConfirm(page, {
      header: 'Delete Dailies',
      message: 'Only the folder(s) will be deleted. Lists inside the folder will remain.',
      cancel: 'Cancel',
      confirm: 'Delete',
    })
    await answerConfirm(page, 'close')
    await expect(lists.listRow('Dailies')).toBeVisible()
    expect(await api.listEntityListFolders(projectName)).toHaveLength(1)
    expect(changes).toEqual([])

    await lists.rowMenu('Dailies', 'Delete (folder only)')
    // the delete button has the focus
    await expect(confirmDialog(page).getByRole('button', { name: 'Delete' })).toBeFocused()
    await page.keyboard.press('Enter')

    await expect(lists.listRow('Dailies')).toBeHidden()
    await expect(lists.listRow('Monday picks')).toBeVisible()
    await expect.poll(() => api.listEntityListFolders(projectName)).toEqual([])
    expect((await api.getEntityList(projectName, listId)).entityListFolderId).toBeNull()
  })
})
