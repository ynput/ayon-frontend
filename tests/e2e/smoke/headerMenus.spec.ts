import { menuItem } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'

// The menus of the header's buttons are not part of the start up code: they load a little later, or
// with the first click.
test('the header and admin menus open with the first click and take the focus', async ({
  page,
}) => {
  for (const [button, first, last] of [
    ['help', 'Community Forum', 'GraphQL Explorer'],
    ['Admin', 'Services', 'Restart Server'],
    ['User menu', 'Account', 'Sign out'],
  ]) {
    // a fresh page each time, so the click comes before the menus were loaded in the background
    await page.goto('/account')
    const opener = page.getByRole('button', { name: button, exact: true })
    await opener.click()
    await expect(menuItem(page, last)).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => !!document.activeElement?.closest('#ayon-menu-content')))
      .toBe(true)
    await expect(menuItem(page, first)).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(menuItem(page, last)).toHaveCount(0)
    await expect(opener).toBeFocused()
  }
})
