import { expect, test } from '../fixtures'
import { hasPowerpack, ListsPage } from '../pages/ListsPage'
import { requireAddon } from '../support/addons'
import { answerConfirm, expectConfirm, recordChanges } from '../support/confirm'
import { toast } from '@ynput/ayon-e2e'

test.describe('list attributes', () => {
  test.beforeEach(async ({ api }) => {
    test.skip(!(await hasPowerpack(api)), 'list attributes need the powerpack addon')
  })

  test('add an attribute to a list and rename it', async ({ page, api, projectName }) => {
    const listId = await api.createEntityList(projectName, { label: 'Client picks' })
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.openList('Client picks')

    await lists.createListAttribute('Client note')

    await expect(toast(page, 'Attribute updated successfully')).toBeVisible()
    await expect
      .poll(() => api.getEntityListAttributes(projectName, listId))
      .toEqual([
        {
          name: 'clientNote',
          data: expect.objectContaining({ type: 'string', title: 'Client note' }),
        },
      ])

    await lists.renameListAttribute('Client note', 'Client remark')

    await expect
      .poll(() => api.getEntityListAttributes(projectName, listId))
      .toEqual([{ name: 'clientNote', data: expect.objectContaining({ title: 'Client remark' }) }])
  })

  test('set a list attribute on an item', async ({ page, api, projectName }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const comp = await api.createTask(projectName, { folderId: shot.id, name: 'comp' })
    const anim = await api.createTask(projectName, { folderId: shot.id, name: 'anim' })
    const listId = await api.createEntityList(projectName, { label: 'Client picks' })
    await api.addEntityListItem(projectName, listId, comp.id)
    await api.addEntityListItem(projectName, listId, anim.id)
    await api.setEntityListAttributes(projectName, listId, [
      { name: 'clientNote', data: { type: 'string', title: 'Client note' } },
    ])
    await api.setWorkingViewColumns('lists', projectName, ['name', 'attrib_clientNote'])
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.openList('Client picks')

    const note = await lists.stableItemCell('comp', 'attrib_clientNote')
    await lists.editItemTextCell(note, 'More grain')

    await expect(note).toHaveText('More grain')
    await expect
      .poll(async () =>
        (
          await api.getEntityList(projectName, listId)
        ).items.map((i) => [i.entityId, i.attrib.clientNote]),
      )
      .toEqual([
        [comp.id, 'More grain'],
        [anim.id, undefined],
      ])
    expect((await api.getTask(projectName, comp.id)).attrib.clientNote).toBeUndefined()
  })

  test('deleting a list attribute asks first', async ({ page, api, projectName }) => {
    const listId = await api.createEntityList(projectName, { label: 'Client picks' })
    await api.setEntityListAttributes(projectName, listId, [
      { name: 'clientNote', data: { type: 'string', title: 'Client note' } },
      { name: 'round', data: { type: 'integer', title: 'Review round' } },
    ])
    const names = async () =>
      (await api.getEntityListAttributes(projectName, listId)).map((a) => a.name)
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.openList('Client picks')
    await lists.openListAttributes()
    const changes = recordChanges(page, /\/attributes/)

    await lists.askDeleteListAttribute('Client note')
    await expectConfirm(page, {
      header: /^Delete/,
      message: 'Are you sure you want to delete the attribute "clientNote"?',
      cancel: 'Cancel',
      confirm: 'Delete',
    })
    await answerConfirm(page, 'Cancel')
    expect(await names()).toEqual(['clientNote', 'round'])
    expect(changes).toEqual([])

    await lists.askDeleteListAttribute('Client note')
    await answerConfirm(page, 'Delete')

    await expect(toast(page, 'Attribute deleted successfully')).toBeVisible()
    await expect.poll(names).toEqual(['round'])
    await expect(page.getByText('Review round', { exact: true }).last()).toBeVisible()
    await expect(page.getByText('Client note', { exact: true })).toHaveCount(0)
    expect(changes).toHaveLength(1)
  })

  test('removing the list values of a column asks first', async ({ page, api, projectName }) => {
    await requireAddon(api, 'powerpack', { license: true, minVersion: '1.6.8' })
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const listId = await api.createEntityList(projectName, { label: 'Client picks' })
    for (const name of ['comp', 'anim']) {
      const task = await api.createTask(projectName, { folderId: shot.id, name })
      await api.updateTask(projectName, task.id, { attrib: { description: `${name} task` } })
      await api.addEntityListItem(projectName, listId, task.id)
    }
    const { items } = await api.getEntityList(projectName, listId)
    for (const item of items) {
      await api.patch(`/api/projects/${projectName}/lists/${listId}/items/${item.id}`, {
        attrib: { description: 'list value', priority: 'high' },
      })
    }
    const values = async (name: string) =>
      (await api.getEntityList(projectName, listId)).items.map((i) => i.attrib[name])
    expect(await values('description')).toEqual(['list value', 'list value'])
    await api.setWorkingViewColumns('lists', projectName, [
      'name',
      'attrib_description',
      'attrib_priority',
    ])
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    await lists.openList('Client picks')
    await lists.showListValues()
    const cell = await lists.stableItemCell('comp', 'attrib_description')
    await expect(cell).toHaveText('list value')
    const changes = recordChanges(page, /\/(items|operations)$/)

    await lists.itemColumnMenu('attrib_description', 'Remove list values in column')
    await expectConfirm(page, {
      header: 'Remove list values in column',
      message: "Removes this column's list values from every item of the list.",
      cancel: 'Cancel',
      confirm: 'Remove',
    })
    await answerConfirm(page, 'Escape')
    await expect(cell).toHaveText('list value')
    expect(await values('description')).toEqual(['list value', 'list value'])
    expect(changes).toEqual([])

    await lists.itemColumnMenu('attrib_description', 'Remove list values in column')
    await answerConfirm(page, 'Remove')

    await expect(toast(page, 'Remove list values in column: 2 items')).toBeVisible()
    await expect(cell).toHaveText('comp task')
    // the other column keeps its list values
    expect(await values('priority')).toEqual(['high', 'high'])
    expect(await values('description')).not.toContain('list value')
    expect(changes).toHaveLength(1)
  })
})
