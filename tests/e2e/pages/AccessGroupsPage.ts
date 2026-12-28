import { expect, Page } from '@playwright/test'
import { menuItem, switchBody, toast } from '@ynput/ayon-e2e'
import { SettingsEditor } from './SettingsEditor'

export class AccessGroupsPage {
  readonly editor: SettingsEditor

  constructor(readonly page: Page) {
    this.editor = new SettingsEditor(page)
  }

  async goto() {
    await this.page.goto('/settings/accessGroups')
    await expect(this.newButton).toBeVisible()
  }

  // an icon-only button in the header of the list
  get newButton() {
    return this.page.locator('button[data-tooltip="New access group"]')
  }

  /** Manage projects > Project permissions: the same groups with the project's own settings */
  async gotoProject(project: string) {
    await this.page.goto(`/manageProjects/permissions?project=${project}`)
    await expect(this.page.getByRole('grid', { name: 'Access groups' })).toBeVisible({
      timeout: 30_000,
    })
  }

  row(name: string) {
    return this.page
      .getByRole('grid', { name: 'Access groups' })
      .getByRole('row', { name, exact: true })
  }

  /** Types in the search of the list, which the search button in its header opens */
  async search(text: string) {
    const header = this.page.locator('.table-list-header')
    const field = header.getByPlaceholder('Search')
    if (!(await field.isVisible())) await header.locator('[data-pin-id="search"]').click()
    await field.fill(text)
  }

  // FLAG: the mark is a colour only, so it is checked by its class
  async expectProjectMark(name: string, marked = true) {
    await expect(this.row(name)).toBeVisible()
    await expect(this.row(name).locator('.changed-project')).toHaveCount(marked ? 1 : 0)
  }

  async expectSelected(name: string, selected = true) {
    await expect(this.row(name)).toHaveAttribute('aria-selected', String(selected))
  }

  async select(name: string, section = 'Studio permissions') {
    await this.row(name).click()
    await this.expectSelected(name)
    await expect(this.editor.sectionHeader(section)).toBeVisible()
  }

  restrictionCheckbox(title: string) {
    return this.editor.sectionHeader(title).getByRole('checkbox')
  }

  async setRestriction(title: string, enabled: boolean) {
    const checkbox = this.restrictionCheckbox(title)
    await expect(checkbox).toBeChecked({ checked: !enabled })
    await switchBody(this.editor.sectionHeader(title)).click()
    await expect(checkbox).toBeChecked({ checked: enabled })
  }

  /** Delete access group in the list header's menu */
  async openDelete() {
    await this.page.locator('.table-list-header-more').click()
    return menuItem(this.page, 'Delete access group')
  }

  async save() {
    await this.page.getByRole('button', { name: 'Save Changes' }).click()
    await expect(toast(this.page, 'Project access group settings saved')).toBeVisible()
  }
}
