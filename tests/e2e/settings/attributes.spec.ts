import { expect, test } from '../fixtures'
import { confirmDialog, dialog } from '@ynput/ayon-e2e'
import { AttributesPage } from '../pages/AttributesPage'

test.describe('attribute library: unsaved changes', () => {
  test('an added attribute is marked unsaved and leaving the page asks first', async ({ page }) => {
    // the attribute list is studio wide: nothing in this test may save it
    await page.route('**/api/attributes', (route) =>
      route.request().method() === 'GET' ? route.fallback() : route.abort(),
    )
    const library = new AttributesPage(page)
    await library.goto()
    // the loaded list replaces local rows: wait for it before adding one
    await expect(library.row('resolutionWidth')).toBeVisible()

    await page.getByRole('button', { name: 'Add attribute' }).click()
    await dialog(page, 'New attribute').getByRole('textbox').first().fill('Unsaved check')
    const editor = dialog(page, 'Unsaved check')
    // the dialog only adds it to the list, "Save changes" saves the list
    await expect(editor.getByRole('button', { name: /Create attribute$/ })).toHaveCount(0)
    await editor.getByRole('button', { name: /Add attribute$/ }).click()
    await expect(editor).toBeHidden()

    await library.filter('unsavedCheck')
    await expect(library.row('unsavedCheck')).toHaveClass(/\bchanged\b/)
    await library.filter('resolution')
    await expect(library.row('resolutionWidth')).not.toHaveClass(/\bchanged\b/)

    const bundles = page.getByRole('link', { name: 'Bundles', exact: true })
    await bundles.click()
    const prompt = confirmDialog(page)
    await expect(prompt).toContainText('The attributes have unsaved changes')
    await prompt.getByRole('button', { name: 'Stay' }).click()
    await expect(prompt).toBeHidden()
    await expect(page).toHaveURL(/\/settings\/attributes(\?|$)/)
    await library.filter('unsavedCheck')
    await expect(library.row('unsavedCheck')).toHaveClass(/\bchanged\b/)

    // leaving drops the change, so nothing is left to prompt for when the test ends
    await bundles.click()
    await prompt.getByRole('button', { name: 'Leave' }).click()
    await expect(page).toHaveURL(/\/settings\/bundles(\?|$)/)
  })

  test('saving an attribute without changes leaves the page free to go', async ({ page }) => {
    await page.route('**/api/attributes', (route) =>
      route.request().method() === 'GET' ? route.fallback() : route.abort(),
    )
    const library = new AttributesPage(page)
    await library.goto()
    await library.filter('resolution')
    await library.row('resolutionWidth').dblclick()
    const editor = page
      .locator('.dialog')
      .filter({ has: page.getByRole('button', { name: /Save attribute$/ }) })
    await editor.getByRole('button', { name: /Save attribute$/ }).click()
    await expect(editor).toBeHidden()

    await expect(library.row('resolutionWidth')).not.toHaveClass(/\bchanged\b/)
    await page.getByRole('link', { name: 'Bundles', exact: true }).click()
    await expect(page).toHaveURL(/\/settings\/bundles(\?|$)/)
    await expect(confirmDialog(page)).toBeHidden()
  })
})
