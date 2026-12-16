import { expect, Locator, Page } from '@playwright/test'

/** /settings/attributes — the studio attribute library. Tests must never save it. */
export class AttributesPage {
  constructor(readonly page: Page) {}

  async goto() {
    await this.page.goto('/settings/attributes')
    await expect(this.page.getByPlaceholder('Filter attributes')).toBeVisible()
  }

  async filter(text: string) {
    await this.page.getByPlaceholder('Filter attributes').fill(text)
  }

  row(name: string) {
    return this.page
      .getByRole('row')
      .filter({ has: this.page.getByRole('gridcell', { name, exact: true }) })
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
