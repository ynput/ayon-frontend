import { expect, Page } from '@playwright/test'
import { toast } from '@ynput/ayon-e2e'

/** The views menu of a project page, opened from the icon next to the page's tab */
export class ViewsMenu {
  constructor(readonly page: Page) {}

  async open() {
    // FLAG: the views button is an icon next to the page tab, not a button
    await this.page
      .locator('.icon', { hasText: /^view_quilt$/ })
      .first()
      .click()
    await expect(this.page.getByText('Create new view', { exact: true })).toBeVisible()
  }

  item(label: string) {
    return this.page
      .getByRole('listitem')
      .filter({ has: this.page.getByText(label, { exact: true }) })
  }

  /** Resets the user's own view, which is called "Personal view" without a Power Pack license */
  async resetWorkingView() {
    await this.page
      .getByRole('listitem')
      .filter({ has: this.page.getByText(/^(Working|Personal) view$/) })
      .getByRole('button', { name: 'restart_alt', exact: true })
      .click()
    await expect(toast(this.page, 'View reset to default settings')).toBeVisible()
  }

  /** The save button of a view that is not selected: saves the current settings over that view */
  async askSaveOver(label: string) {
    await this.item(label).hover()
    await this.item(label).getByRole('button', { name: 'save', exact: true }).click()
  }

  /** Default view > Studio or Project, with a default view set or not */
  defaultView(scope: 'Studio' | 'Project', isSet: boolean) {
    return this.page.getByRole('button', { name: `${isSet ? 'close' : 'add'} ${scope}` })
  }

  async askRemoveDefault(scope: 'Studio' | 'Project') {
    // FLAG: the X is an icon inside the button, which loads the default view instead
    await this.defaultView(scope, true).locator('.icon').click()
  }
}
