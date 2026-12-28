import { expect, Page } from '@playwright/test'

/** The project switcher on the left, opened with the header's projects button */
export class ProjectMenu {
  constructor(readonly page: Page) {}

  get root() {
    return this.page
      .getByRole('complementary')
      .filter({ has: this.page.getByRole('heading', { name: 'Projects', exact: true }) })
  }

  async open() {
    // FLAG: icon-only button, its name is the icon ligature
    await this.page.getByRole('button', { name: 'left_panel_open', exact: true }).click()
    await expect(this.root).toBeVisible()
  }

  row(name: string) {
    return this.root.getByRole('row').filter({ hasText: name })
  }

  async search(text: string) {
    await this.root.getByRole('button', { name: 'search', exact: true }).click()
    await this.root.getByPlaceholder('Search projects').fill(text)
  }

  folderExpander(label: string) {
    // FLAG: icon-only button, its name is the icon ligature
    return this.row(label).getByRole('button', { name: /^(chevron_right|expand_more)$/ })
  }

  async clickBeside() {
    const { width, height } = this.page.viewportSize()!
    await this.page.mouse.click(width - 100, height / 2)
  }
}
