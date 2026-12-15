import { dialog } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { OverviewPage } from '../pages/OverviewPage'

const ACTION = {
  identifier: 'e2e.add-note',
  label: 'Add note',
  category: 'workflow',
  featured: true,
  icon: { type: 'material-symbols', name: 'edit_note' },
  addonName: 'e2e',
  addonVersion: '1.0.0',
  variant: 'production',
}

const FORM = {
  type: 'form',
  success: true,
  payload: {
    title: 'Add a note',
    fields: [{ type: 'text', name: 'note', label: 'Note' }],
    submit_label: 'Submit',
    cancel_label: 'Cancel',
  },
}

test('keys pressed in an action form do not reach the overview behind it', async ({
  page,
  api,
  projectName,
}) => {
  const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  await api.createTask(projectName, { folderId: folder.id, name: 'layout', taskType: 'Layout' })

  await page.route('**/api/actions/list**', (route) =>
    route.fulfill({ json: { actions: [ACTION] } }),
  )
  await page.route('**/api/actions/execute**', (route) => route.fulfill({ json: FORM }))

  const overview = new OverviewPage(page)
  await overview.goto(projectName)
  await overview.expand('sh010')
  const panel = await overview.openDetails('layout')

  await panel.root.locator(`.action[data-tooltip="${ACTION.label}"]`).click()
  const form = dialog(page, FORM.payload.title)
  await expect(form).toBeVisible()

  // N and T are the overview's create shortcuts
  await page.keyboard.press('n')
  await page.keyboard.press('t')
  await expect(form).toBeVisible()
  await expect(overview.createDialog()).toBeHidden()

  const note = form.getByRole('textbox')
  await note.click()
  await page.keyboard.type('needs a new camera')
  await expect(note).toHaveValue('needs a new camera')

  await form.locator('.header').click()
  await page.keyboard.press('Escape')
  await expect(form).toBeHidden()
  await expect(panel.root).toBeVisible()
})
