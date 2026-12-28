import { expect, Page } from '@playwright/test'

/** The project switcher under the project name in the header */
export class ProjectMenu {
  constructor(readonly page: Page) {}

  get root() {
    return this.page.getByRole('complementary', { name: 'Switch project' })
  }

  async open() {
    await this.page.locator('#context-pill button[aria-haspopup="dialog"]').click()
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
