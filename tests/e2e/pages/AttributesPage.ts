import { expect, Locator, Page } from '@playwright/test'
import { SearchFilterBar } from './SearchFilterBar'

/** /settings/attributes — the studio attribute library. Tests must never save it. */
export class AttributesPage {
  readonly filters: SearchFilterBar

  constructor(readonly page: Page) {
    this.filters = new SearchFilterBar(page)
  }

  async goto() {
    await this.page.goto('/settings/attributes')
    await expect(this.row('resolutionWidth')).toBeVisible()
  }

  async filter(text: string) {
    await this.filters.search(text)
    await expect(this.row('priority')).toBeHidden()
  }

  row(name: string) {
    return this.page
      .getByRole('row')
      .filter({ has: this.page.getByRole('gridcell', { name, exact: true }) })
  }

  async expectUnsaved(name: string, unsaved = true) {
    const row = expect(this.row(name))
    // FLAG: the mark is a colour only, so it is found by its CSS class
    await (unsaved ? row : row.not).toHaveClass(/\bchanged\b/)
  }

  async expectSelected(name: string, selected = true) {
    await expect(this.row(name)).toHaveAttribute('aria-selected', String(selected))
  }

  /** the panel that edits the selected attribute */
  get editor() {
    return this.page.getByRole('complementary', { name: 'Attribute editor' })
  }

  /** a field of the attribute form, in the panel or the new attribute dialog, by its label */
  field(form: Locator, label: string) {
    return form.locator(`div:has(> label:text-is("${label}"))`)
  }

  async select(name: string) {
    await this.row(name).click()
    await this.expectSelected(name)
  }
}
