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

  handle(name: string) {
    return this.row(name).getByRole('button', { name: 'Reorder' })
  }

  /** Moves the row down by its handle: Space picks it up, the arrow keys move it, Space drops it */
  async moveDownWithKeys(name: string, targets: string[]) {
    // what a screen reader is told at each step
    const announced = (text: string) =>
      expect(this.page.getByRole('status').filter({ hasText: text })).toBeAttached()
    await this.handle(name).focus()
    await this.page.keyboard.press('Space')
    // picked up, it is over its own place
    await announced(`${name} was moved over droppable area ${name}`)
    for (const target of targets) {
      await this.page.keyboard.press('ArrowDown')
      await announced(`${name} was moved over droppable area ${target}`)
    }
    await this.page.keyboard.press('Space')
    await announced(`${name} was dropped over droppable area ${targets.at(-1)}`)
  }

  async sort(header: string) {
    const column = this.page
      .getByRole('grid', { name: 'Attributes' })
      .getByRole('columnheader')
      .filter({ has: this.page.getByText(header, { exact: true }) })
    // the sort button shows on hover
    await column.hover()
    await column.getByRole('button', { name: 'sort' }).click()
    return column
  }
}
