import { expect, test } from '../fixtures'
import { toast } from '@ynput/ayon-e2e'
import { SettingsEditor } from '../pages/SettingsEditor'

const PROFILES = 'root_tools_Workfiles_last_workfile_on_startup'
const TASK_TYPES = `${PROFILES}_0_task_types`

test('a value that is no longer an option is listed and can be removed', async ({
  page,
  api,
  projectName,
}) => {
  const { addons } = await api.get('/api/addons')
  const coreVersion = addons.find((a: any) => a.name === 'core')?.productionVersion
  test.skip(!coreVersion, 'the production bundle needs the core addon')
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
    await page.locator('.addon-list-table').getByRole('cell', { name: 'Core', exact: true }).click()
    for (const section of ['root_tools', 'root_tools_Workfiles', PROFILES]) {
      await editor.expandSection(editor.section(section))
    }
    await expect(editor.field(TASK_TYPES)).toBeVisible({ timeout: 5_000 })
  }).toPass()

  await editor.dropdownButton(TASK_TYPES).click()
  const retired = page.locator('.options li.option').filter({ hasText: 'Retired' })
  await expect(retired).toBeVisible()
  await retired.click()
  await expect(retired).toBeHidden()
  // the removed option leaves the list and takes the focus with it, so Escape does not reach the dropdown
  await editor.dropdownButton(TASK_TYPES).click()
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
