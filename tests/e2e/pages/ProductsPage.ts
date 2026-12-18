import { expect, Locator, Page } from '@playwright/test'
import { menuItem, toast } from '@ynput/ayon-e2e'
import { SearchFilterBar } from './SearchFilterBar'

export class ProductsPage {
  readonly table: Locator
  readonly filters: SearchFilterBar

  constructor(readonly page: Page) {
    this.filters = new SearchFilterBar(page)
    this.table = page
      .getByRole('table')
      .filter({ has: page.getByRole('columnheader', { name: 'Version / Product' }) })
  }

  async goto(project: string) {
    await this.page.goto(`/projects/${project}/products`)
    await expect(this.table).toBeVisible({ timeout: 30_000 })
  }

  row(name: string): Locator {
    return this.table.getByRole('row').filter({ hasText: name })
  }

  cell(name: string, columnId: string): Locator {
    return this.row(name).locator(`td.${columnId}`)
  }

  async setEnumCell(name: string, columnId: string, value: string) {
    await this.cell(name, columnId).dblclick()
    await this.page.locator(`.options [data-value="${value}"]`).first().click()
  }

  async clickCell(name: string, columnId: string, { shift = false } = {}) {
    const cell = this.cell(name, columnId)
    // click the left edge: the chevron on the right of enum cells opens their dropdown straight away
    await cell.click({ position: { x: 4, y: 4 }, modifiers: shift ? ['Shift'] : [] })
    await expect(cell).toHaveClass(/selected/)
  }

  /** Type into a number or text cell and press Enter; leaves it to the caller to wait for the result */
  async typeInCell(name: string, columnId: string, value: string) {
    const cell = this.cell(name, columnId)
    await cell.dblclick()
    const input = cell.locator('input')
    await expect(input).toBeFocused()
    await input.fill(value)
    await input.press('Enter')
  }

  async openInViewer(name: string) {
    await this.cell(name, 'name').click({ button: 'right' })
    await menuItem(this.page, 'Open in viewer').click()
  }

  async openDetails(name: string) {
    await this.cell(name, 'name').dblclick()
  }

  // FLAG: header names change on hover (their icon buttons appear), so headers are found by data-column-id
  columnHeader(columnId: string) {
    return this.table.locator(`th[data-column-id="${columnId}"]`)
  }

  async columnMenu(columnId: string, item: string) {
    const header = this.columnHeader(columnId)
    await header.hover()
    await header.getByRole('button', { name: 'more_horiz', exact: true }).click()
    await menuItem(this.page, item).click()
  }

  async groupBy(label: string) {
    await this.page.getByRole('button', { name: /^Group by/ }).click()
    await this.page.locator('.options').getByText(label, { exact: true }).click()
  }

  groupRows() {
    return this.table.locator('tr.group-row')
  }

  /** Views menu > Working view > "Reset to Default", to AYON's defaults (no project or studio default view) */
  async resetWorkingView() {
    // FLAG: the views button is an icon next to the page tab, not a button
    await this.page.locator('.icon', { hasText: /^view_quilt$/ }).first().click()
    await this.page
      .locator('li', { hasText: 'Working' })
      .getByRole('button', { name: 'restart_alt', exact: true })
      .click()
    await expect(toast(this.page, 'View reset to default settings')).toBeVisible()
    await this.page.keyboard.press('Escape')
  }
}
