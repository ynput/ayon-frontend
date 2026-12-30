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

  columnHeader(columnId: string) {
    return this.table.locator(`th[data-column-id="${columnId}"]`)
  }

  /** Add column menu > each submenu in turn (e.g. 'Folder fields', 'Folder attributes') > label */
  async showColumn(label: string, ...submenus: string[]) {
    await this.page.getByRole('button', { name: 'add', exact: true }).click()
    const path = [...submenus, label]
    for (let i = 0; i < submenus.length; i++) {
      // a hover while the menu still opens doesn't open the submenu, and hovering the same spot
      // again sends no new event: leave it and hover again until the submenu shows
      await expect(async () => {
        if (i === 0) await this.page.mouse.move(0, 0)
        await menuItem(this.page, submenus[i]).hover()
        await expect(menuItem(this.page, path[i + 1])).toBeVisible({ timeout: 1000 })
      }).toPass()
    }
    await menuItem(this.page, label).click()
    // items toggle without closing the menu; each Escape closes one (sub)menu
    for (let i = 0; i <= submenus.length; i++) await this.page.keyboard.press('Escape')
    await expect(menuItem(this.page, label)).toBeHidden()
  }

  async columnMenu(columnId: string, item: string) {
    const header = this.columnHeader(columnId)
    await header.hover()
    await header.getByRole('button', { name: 'more_horiz', exact: true }).click()
    await menuItem(this.page, item).click()
  }

  // FLAG: the sort button is icon-only and only shows while the header is hovered
  async toggleSort(columnId: string) {
    const header = this.columnHeader(columnId)
    await header.hover()
    await header.getByRole('button', { name: 'sort', exact: true }).click()
  }

  async openSortSettings() {
    await this.page.getByRole('button', { name: 'settings Customize', exact: true }).click()
    await this.page.locator('.setting-option').filter({ hasText: 'Sort' }).click()
    await expect(this.page.locator('.sort-settings')).toBeVisible()
  }

  availableSortKey(columnId: string) {
    return this.page.locator(`.sort-settings .available [data-sort-id="${columnId}"]`)
  }

  sortKey(columnId: string) {
    return this.page.locator(`.sort-settings .sorted [data-sort-id="${columnId}"]`)
  }

  async addSortKey(columnId: string) {
    await this.availableSortKey(columnId).click()
    await expect(this.sortKey(columnId)).toBeVisible()
  }

  async flipSortKey(columnId: string) {
    await this.sortKey(columnId)
      .getByRole('button', { name: /^arrow_(up|down)ward$/ })
      .click()
  }

  nameCells() {
    return this.table.locator('tbody td.name')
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
    await this.page
      .locator('.icon', { hasText: /^view_quilt$/ })
      .first()
      .click()
    await this.page
      .locator('li', { hasText: 'Working' })
      .getByRole('button', { name: 'restart_alt', exact: true })
      .click()
    await expect(toast(this.page, 'View reset to default settings')).toBeVisible()
    await this.page.keyboard.press('Escape')
  }
}
