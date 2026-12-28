import { Page } from '@playwright/test'
import { menuItem } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { AyonApi } from '../support/api'
import { answerConfirm, expectConfirm, recordChanges } from '../support/confirm'
import { OverviewPage } from '../pages/OverviewPage'

/** A shot with one task, opened in the overview details panel */
const setup = async (api: AyonApi, projectName: string) => {
  const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  const task = await api.createTask(projectName, {
    folderId: folder.id,
    name: 'lighting',
    taskType: 'Lighting',
  })
  return { folder, task }
}

const openTask = async (page: Page, projectName: string) => {
  const overview = new OverviewPage(page)
  await overview.goto(projectName)
  await overview.expand('sh010')
  return overview.openDetails('lighting')
}

const commentBodies = (api: AyonApi, projectName: string, taskId: string) => async () =>
  (await api.listActivities(projectName, 'task', taskId)).map((a) => a.body)

test.describe('activity feed', () => {
  test('add a comment to a task', async ({ page, api, projectName }) => {
    const { task } = await setup(api, projectName)
    const panel = await openTask(page, projectName)

    await panel.addComment('First pass looks great')

    await expect.poll(commentBodies(api, projectName, task.id)).toEqual(['First pass looks great'])
  })

  test('a click anywhere in the comment box starts typing, not only on its first line', async ({
    page,
    api,
    projectName,
  }) => {
    await setup(api, projectName)
    const panel = await openTask(page, projectName)
    await panel.openCommentBox()
    await panel.commentEditor.blur()
    await expect(panel.commentEditor).not.toBeFocused()

    const box = (await panel.commentEditor.locator('../..').boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height - 8)
    await expect(panel.commentEditor).toBeFocused()
  })

  test('edit a comment', async ({ page, api, projectName }) => {
    const { task } = await setup(api, projectName)
    await api.createComment(projectName, 'task', task.id, 'Typo in this coment')
    const panel = await openTask(page, projectName)

    await panel.editComment('Typo in this coment', 'Fixed comment')

    await expect(panel.comment('Typo in this coment')).toBeHidden()
    await expect.poll(commentBodies(api, projectName, task.id)).toEqual(['Fixed comment'])
  })

  test('delete a comment', async ({ page, api, projectName }) => {
    const { task } = await setup(api, projectName)
    await api.createComment(projectName, 'task', task.id, 'Keep this one')
    await api.createComment(projectName, 'task', task.id, 'Remove this one')
    const panel = await openTask(page, projectName)

    const changes = recordChanges(page, /\/activities\//)

    await panel.askDeleteComment('Remove this one')
    await expectConfirm(page, {
      header: /^Delete/,
      message: 'Are you sure you want to delete this comment?',
      cancel: 'Cancel',
      confirm: 'Delete',
    })
    await answerConfirm(page, 'Cancel')
    await expect(panel.comment('Remove this one')).toBeVisible()
    expect(await api.listActivities(projectName, 'task', task.id)).toHaveLength(2)

    await panel.deleteComment('Remove this one')

    await expect(panel.comment('Keep this one')).toBeVisible()
    await expect.poll(commentBodies(api, projectName, task.id)).toEqual(['Keep this one'])
    // cancelling sent nothing: the confirmed delete is the only one
    expect(changes).toHaveLength(1)
  })

  test('deleting a review asks first', async ({ page, api, projectName }) => {
    const { folder, task } = await setup(api, projectName)
    await api.post(`/api/projects/${projectName}/tasks/${task.id}/activities`, {
      activityType: 'version.review',
      body: 'approved',
      data: { feedback: 'approve' },
    })
    await api.createComment(projectName, 'task', task.id, 'Keep this one')
    const reviews = () =>
      api.listActivities(projectName, 'task', task.id, ['version.review']).then((r) => r.length)
    expect(await reviews()).toBe(1)
    const panel = await openTask(page, projectName)
    const review = panel.root.locator('.feed .approve.deletable')
    const changes = recordChanges(page, /\/activities\//)

    await review.click({ button: 'right' })
    await menuItem(page, 'Delete').click()
    await expectConfirm(page, {
      header: /^Delete/,
      message: 'Are you sure you want to delete this review?',
      cancel: 'Cancel',
      confirm: 'Delete',
    })
    await answerConfirm(page, 'Escape')
    await expect(review).toBeVisible()
    expect(await reviews()).toBe(1)

    await review.click({ button: 'right' })
    await menuItem(page, 'Delete').click()
    await answerConfirm(page, 'Delete')

    await expect(review).toBeHidden()
    await expect(panel.comment('Keep this one')).toBeVisible()
    await expect.poll(reviews).toBe(0)
    expect(changes).toHaveLength(1)
    expect((await api.getTask(projectName, task.id)).folderId).toBe(folder.id)
  })

  test('add and remove a reaction on a comment', async ({ page, api, projectName }) => {
    const { task } = await setup(api, projectName)
    await api.createComment(projectName, 'task', task.id, 'React to me')
    const panel = await openTask(page, projectName)
    const reactions = async () =>
      (await api.listActivities(projectName, 'task', task.id))[0].reactions.map(
        (r: any) => r.reaction,
      )

    await panel.react('React to me', '👍')
    await expect(panel.reaction('React to me', '👍')).toHaveClass(/active/)
    await expect.poll(reactions).toEqual(['thumb_up'])

    // clicking an existing reaction toggles it off again
    await panel.reaction('React to me', '👍').click()
    await expect(panel.comment('React to me').locator('.emoji', { hasText: '👍' })).toHaveCount(0)
    await expect.poll(reactions).toEqual([])
  })

  test('change the task status from the details panel', async ({ page, api, projectName }) => {
    const { task } = await setup(api, projectName)
    const panel = await openTask(page, projectName)

    await panel.setStatus('Pending review')

    await expect
      .poll(async () => (await api.getTask(projectName, task.id)).status)
      .toBe('Pending review')
  })
})

test.describe('activity feed checklists and filters', () => {
  test('tick a checklist item in a comment', async ({ page, api, projectName }) => {
    const { task } = await setup(api, projectName)
    await api.createComment(
      projectName,
      'task',
      task.id,
      'Notes:\n\n* [ ] fix hands\n* [ ] fix feet',
    )
    const panel = await openTask(page, projectName)
    await panel.openSearch()
    await expect(panel.checklistsFilter).toHaveText(/0\/2/)

    await panel.toggleChecklistItem('Notes:', 'fix feet')

    await expect(panel.checklistItem('Notes:', 'fix feet')).toBeChecked()
    await expect(panel.checklistItem('Notes:', 'fix hands')).not.toBeChecked()
    await expect(panel.checklistsFilter).toHaveText(/1\/2/)
    await expect
      .poll(commentBodies(api, projectName, task.id))
      .toEqual(['Notes:\n\n* [ ] fix hands\n* [x] fix feet'])
  })

  test('show only comments in the feed', async ({ page, api, projectName }) => {
    const { task } = await setup(api, projectName)
    await api.createComment(projectName, 'task', task.id, 'Lighting is too dark')
    await api.updateTask(projectName, task.id, { status: 'In progress' })
    const panel = await openTask(page, projectName)
    const statusChange = panel.activity(/Not ready.*In progress/)
    await expect(statusChange).toBeVisible()

    await panel.openSearch()
    await panel.commentsFilter.click()

    // the feed reloads with the filter; the comment showing again means the filtered list is in
    await expect(panel.comment('Lighting is too dark')).toBeVisible()
    await expect(statusChange).toBeHidden()
  })

  test('a click outside the feed filter closes its dropdown', async ({
    page,
    api,
    projectName,
  }) => {
    await setup(api, projectName)
    const panel = await openTask(page, projectName)
    await panel.openSearch()
    const search = panel.root.getByRole('textbox', { name: 'Search and filter' })
    const versionsOption = panel.root
      .getByRole('listitem')
      .filter({ has: page.getByText('Versions', { exact: true }) })

    const outside = {
      'the panel header': panel.header,
      'the table': page.getByRole('columnheader', { name: 'Type', exact: true }),
    }
    for (const [where, target] of Object.entries(outside)) {
      await search.click()
      await expect(versionsOption, `open before clicking ${where}`).toBeVisible()
      // force: the dropdown's backdrop covers the page; both targets lie outside the dropdown
      await target.click({ force: true })
      await expect(versionsOption, `closed after clicking ${where}`).toBeHidden()
    }
  })
})
