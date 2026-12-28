import { expect, test } from '../fixtures'
import { toast } from '@ynput/ayon-e2e'
import { SettingsEditor } from '../pages/SettingsEditor'
import { requireAddon } from '../support/addons'

const PROFILES = 'root_tools_Workfiles_last_workfile_on_startup'
const TASK_TYPES = `${PROFILES}_0_task_types`

test('a value that is no longer an option is listed and can be removed', async ({
  page,
  api,
  projectName,
}) => {
  const coreVersion = await requireAddon(api, 'core')
  const settingsUrl = `/api/addons/core/${coreVersion}/settings/${projectName}`
  const taskType = (await api.getProject(projectName)).taskTypes[0].name

  // "Retired" stands for a task type that was deleted after it was picked
  const settings = await api.get(settingsUrl)
  const profile = settings.tools.Workfiles.last_workfile_on_startup[0]
  test.skip(!profile, 'core needs a default "open last workfile" profile')
  profile.task_types = [taskType, 'Retired']
  await api.post(settingsUrl, settings)

  const editor = new SettingsEditor(page)
  // FLAG: when the schema loads before the settings, the form keeps the schema defaults (an empty
  // profile list) until the page is opened again
  await expect(async () => {
    await page.goto(`/manageProjects/projectSettings?project=${projectName}`)
    await page
      .getByRole('row')
      .filter({ has: page.getByText('Core', { exact: true }) })
      .click()
    for (const section of ['root_tools', 'root_tools_Workfiles', PROFILES]) {
      await editor.expandSection(editor.section(section))
    }
    await expect(editor.field(TASK_TYPES)).toBeVisible({ timeout: 5_000 })
  }).toPass()

  await editor.dropdownButton(TASK_TYPES).click()
  const retired = page.locator('.options li.option').filter({ hasText: 'Retired' })
  // the error icon (a material symbol ligature) marks it as no longer an option
  await expect(retired).toContainText('error')
  await retired.click()
  await expect(retired).toBeHidden()
  await expect(editor.dropdownButton(TASK_TYPES)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('.options')).toBeHidden()
  await expect(editor.dropdownButton(TASK_TYPES)).not.toContainText('Retired')

  await page.getByRole('button', { name: 'Save Changes' }).click()
  await expect(toast(page, /saved/i)).toBeVisible()

  await expect
    .poll(async () => {
      const saved = await api.get(settingsUrl)
      return saved.tools.Workfiles.last_workfile_on_startup[0].task_types
    })
    .toEqual([taskType])
})
