import { expect, Page } from '@playwright/test'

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
