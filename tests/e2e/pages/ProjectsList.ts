import { expect, Page } from '@playwright/test'
import { expectRowSelection } from '@ynput/ayon-e2e'

/**
 * The project list side panel (src/containers/ProjectsList), used by the projects manager,
 * the dashboard and the project switcher. Other tests create projects in parallel, so always
 * search for the project instead of relying on its position.
 */
export class ProjectsList {
  constructor(readonly page: Page) {}

  async search(text: string) {
    const input = this.page.getByPlaceholder('Search', { exact: true })
    if (!(await input.isVisible())) {
      await this.page.getByRole('button', { name: 'search', exact: true }).first().click()
    }
    await input.fill(text)
  }

  row(name: string, { exact = false } = {}) {
    return this.page
      .getByRole('row')
      .filter(exact ? { has: this.page.getByText(name, { exact: true }) } : { hasText: name })
  }

  async expectSelection(selected: string[], notSelected: string[] = []) {
    const rows = (names: string[]) => names.map((name) => this.row(name, { exact: true }))
    await expectRowSelection(rows(selected), rows(notSelected))
  }

  async select(name: string) {
    await this.search(name)
    await expect(this.row(name)).toBeVisible()
    await this.row(name).click()
  }

  async openContextMenu(name: string) {
    await this.search(name)
    await expect(this.row(name)).toBeVisible()
    await this.row(name).click({ button: 'right' })
  }
}
