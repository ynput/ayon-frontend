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

  get rows() {
    return this.page.getByRole('grid', { name: 'Attributes' }).getByRole('row')
  }

  /** by the attribute's name, which is in the tooltip of the title */
  row(name: string) {
    return this.rows.filter({
      has: this.page.locator(`[title="${name}"], [title$="(${name})"]`),
    })
  }

  /** the cells are in the order of the columns: the drag handle, the title, the type */
  cell(name: string, column: 'Title' | 'Type') {
    return this.row(name).getByRole('gridcell').nth({ Title: 1, Type: 2 }[column])
  }

  /** drags its row to another place, there is none while the table is sorted */
  handle(name: string) {
    return this.row(name).getByRole('button', { name: 'Drag to reorder' })
  }

  /** Drags the row by its handle onto another row */
  async drag(name: string, target: string) {
    const handle = this.handle(name)
    await handle.hover()
    const from = (await handle.boundingBox())!
    const to = (await this.row(target).boundingBox())!
    const x = from.x + from.width / 2
    await this.page.mouse.down()
    // small steps, or the drag does not start
    await this.page.mouse.move(x, to.y + to.height / 2, { steps: 10 })
    await this.page.mouse.up()
    // FLAG: dnd-kit swallows clicks for 50 ms after a drop, nothing on the page shows when it stops
    await this.page.waitForTimeout(100)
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

  column(header: string) {
    return this.page
      .getByRole('grid', { name: 'Attributes' })
      .getByRole('columnheader')
      .filter({ has: this.page.getByText(header, { exact: true }) })
  }

  /** Drags the right border of a column */
  async widenColumn(header: string, by: number) {
    const handle = (await this.column(header).locator('.resize-handle').boundingBox())!
    const x = handle.x + handle.width / 2
    const y = handle.y + handle.height / 2
    await this.page.mouse.move(x, y)
    await this.page.mouse.down()
    await this.page.mouse.move(x + by, y, { steps: 5 })
    await this.page.mouse.up()
  }

  /** Clicks the sort button of a column: ascending, descending, then not sorted */
  async sort(header: string) {
    const column = this.column(header)
    // the button shows on hover
    await column.hover()
    await column.getByRole('button', { name: 'sort' }).click()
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
