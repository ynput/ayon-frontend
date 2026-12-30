import { expect, Locator, Page } from '@playwright/test'

export class SearchFilterBar {
  /** `root`: the bar, on a page with more than one */
  constructor(readonly page: Page, readonly root: Locator = page.locator('.search-filter')) {}

  // FLAG: the "Search and filter" dropdown is a plain list without menu roles, so items are found by label
  private option(label: string): Locator {
    return this.root
      .getByRole('listitem')
      .filter({ has: this.page.getByText(label, { exact: true }) })
      .first()
  }

  private async open() {
    // the "Search and filter" placeholder is gone once a filter is applied
    await this.root.getByRole('textbox').click()
  }

  /** picks the options one by one: the scope (if the bar has them), the field and its value */
  async add(...labels: string[]) {
    await this.open()
    for (const label of labels) {
      await this.option(label).click()
    }
  }

  /** picks an option of the open list */
  async pick(label: string) {
    await this.option(label).click()
  }

  async addText(scope: string, field: string, text: string) {
    await this.open()
    await this.option(scope).click()
    await this.option(field).click()
    // a free text value is typed into the new chip itself
    await this.root.locator('input:focus').fill(text)
    await this.page.keyboard.press('Enter')
  }

  /** a free text value of a field, on a bar without scopes */
  async addTyped(field: string, text: string) {
    await this.open()
    await this.option(field).click()
    await this.root.locator('input:focus').fill(text)
    await this.page.keyboard.press('Enter')
  }

  /** a search for free text, not limited to a field */
  async search(text: string) {
    await this.open()
    await this.root.getByRole('textbox').fill(text)
    await this.page.keyboard.press('Enter')
  }

  /** closes the list of filters, which applies them */
  async close() {
    await this.page.keyboard.press('Escape')
  }

  /** types into a field's value list without picking anything; returns the listed values */
  async typeValue(scope: string, field: string, text: string): Promise<Locator> {
    await this.open()
    await this.option(scope).click()
    await this.option(field).click()
    await this.root.locator('input:focus').fill(text)
    return this.root.getByRole('listitem')
  }

  /** keeps the typed text as the value, where Enter would pick the first option it matches */
  async addTypedText(scope: string, field: string, text: string) {
    await this.typeValue(scope, field, text)
    // FLAG: the typed text row is only named by the text itself, which the options can contain too
    await this.root.locator('li#search').click()
  }

  // FLAG: filter chips have no role or accessible name, so they are found by their CSS class.
  // A full bar shows chips as icons only, without the label: their tooltip still names it.
  chip(label: string): Locator {
    return this.root.locator(
      `.search-filter-item:has-text("${label}:"), .search-filter-item[data-tooltip*="${label}:"]`,
    )
  }

  /** the chip's tooltip lists its values, also when the chip shows icons only */
  async expectChip(label: string, value: string) {
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    await expect(this.chip(label)).toHaveAttribute('data-tooltip', new RegExp(escaped))
  }

  /** takes every filter off, also a search */
  async clear() {
    const chips = this.root.locator('.search-filter-item')
    while (await chips.count()) {
      const count = await chips.count()
      await chips.first().getByRole('button', { name: 'close', exact: true }).click()
      await expect(chips).toHaveCount(count - 1)
    }
  }

  /** opens the chip's value list */
  async edit(label: string) {
    await this.chip(label).click()
  }

  /** picks another value in the open value list of a chip (`edit`) */
  async pickInstead(value: string) {
    // a chip with a typed value opens with that text, which narrows the list
    await this.root.locator('.search-filter-item input').fill('')
    await this.option(value).click()
  }

  // FLAG: the Excludes switch has no role that names it
  excludes(): Locator {
    return this.root.locator('.operations').getByText('Excludes', { exact: true })
  }

  async remove(label: string) {
    await this.chip(label).getByRole('button', { name: 'close', exact: true }).click()
    await expect(this.chip(label)).toBeHidden()
  }
}
