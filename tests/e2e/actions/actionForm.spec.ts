import { dialog, formRow } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { OverviewPage } from '../pages/OverviewPage'

// A web action that asks for a form, as an addon's action returns it. The action list and its
// execution are faked for the page only: no addon in the bundle has such a form.
const action = {
  identifier: 'e2e.form',
  label: 'Form action',
  category: 'workflow',
  featured: true,
  addonName: 'e2e',
  addonVersion: '1.0.0',
  variant: 'production',
  icon: { type: 'material-symbols', name: 'edit' },
}

const form = {
  type: 'form',
  success: true,
  payload: {
    title: 'Action form',
    submit_label: 'Run',
    cancel_label: 'Cancel',
    fields: [
      { type: 'text', name: 'source', label: 'Source', value: 'fixed', read_only: true },
      { type: 'text', name: 'code', label: 'Code', required: true },
    ],
  },
}

test('an action form keeps read only fields and requires required ones', async ({
  page,
  projectName,
}) => {
  const submitted: Record<string, unknown>[] = []
  await page.route('**/api/actions/list?*', (route) =>
    route.fulfill({ json: { actions: [action] } }),
  )
  await page.route('**/api/actions/execute?*', (route) => {
    const formData = route.request().postDataJSON()?.formData
    if (!formData) return route.fulfill({ json: form })
    submitted.push(formData)
    return route.fulfill({ json: { type: 'simple', success: true, message: 'Action done' } })
  })

  await new OverviewPage(page).goto(projectName)
  await page.locator(`.actions [data-tooltip="${action.label}"]`).click()
  const formDialog = dialog(page, 'Action form')
  await expect(formDialog).toBeVisible()

  const source = formRow(formDialog, 'Source').locator('input')
  await expect(source).toHaveValue('fixed')
  await expect(source).toBeDisabled()

  // an empty required field blocks the run
  const run = formDialog.getByRole('button', { name: 'Run' })
  await run.click()
  await expect(formRow(formDialog, 'Code')).toContainText('Required')
  await expect(formDialog).toBeVisible()
  expect(submitted).toEqual([])

  await formRow(formDialog, 'Code').locator('input').fill('sh010')
  await run.click()
  await expect(formDialog).toBeHidden()
  await expect.poll(() => submitted).toEqual([{ source: 'fixed', code: 'sh010' }])
})
