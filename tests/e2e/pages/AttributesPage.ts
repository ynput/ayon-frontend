import { expect, Page } from '@playwright/test'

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

  get rows() {
    return this.page.getByRole('grid', { name: 'Attributes' }).getByRole('row')
  }

  row(name: string) {
    return this.rows.filter({ has: this.page.getByRole('gridcell', { name, exact: true }) })
  }

  async expectSelected(name: string, selected = true) {
    await expect(this.row(name)).toHaveAttribute('aria-selected', String(selected))
  }

  async select(name: string) {
    await this.row(name).click()
    await this.expectSelected(name)
  }

  /** Drags the row by its handle onto another row */
  async drag(name: string, target: string) {
    const handle = this.row(name).getByRole('button', { name: 'Reorder' })
    await handle.hover()
    const from = (await handle.boundingBox())!
    const to = (await this.row(target).boundingBox())!
    const x = from.x + from.width / 2
    await this.page.mouse.down()
    // small steps, or the drag does not start
    await this.page.mouse.move(x, to.y + to.height / 2, { steps: 10 })
    await this.page.mouse.up()
  }
}
