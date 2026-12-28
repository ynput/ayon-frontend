import { expect, Locator, Page } from '@playwright/test'
import { confirmDialog, dialog, menuItem, toast } from '@ynput/ayon-e2e'
import { HierarchySlicer } from './HierarchySlicer'
import { SearchFilterBar } from './SearchFilterBar'

/** The Tasks or the Workfiles list: its header with search and menu, and its filter bar */
export class ListPane {
  readonly root: Locator

  constructor(readonly page: Page, title: 'Tasks' | 'Workfiles') {
    const header = page
      .locator('.table-list-header')
      .filter({ has: page.locator('.table-list-header-title').getByText(title, { exact: true }) })
    this.root = header.locator('xpath=..')
  }

  row(text: string): Locator {
    return this.root.getByRole('row').filter({ hasText: text })
  }

  /** an empty text closes the search */
  async search(text: string) {
    const input = this.root.locator('.table-list-header').getByPlaceholder('Search')
    if (!(await input.isVisible()) || !text)
      await this.root.locator('[data-pin-id="search"]').click()
    if (text) await input.fill(text)
    else await expect(input).toBeHidden()
  }

  get filterButton() {
    return this.root.locator('[data-pin-id$="-filter"]')
  }

  /** Opens the filter bar and picks a field and its value */
  async filter(field: string, value: string) {
    await this.filterButton.click()
    const bar = this.root.locator('.search-filter')
    await expect(bar).toBeVisible()
    for (const label of [field, value]) {
      await bar
        .getByRole('listitem')
        .filter({ has: this.page.getByText(label, { exact: true }) })
        .first()
        .click()
    }
    await this.page.keyboard.press('Escape')
  }
}

export class WorkfilesPage {
  readonly slicer: HierarchySlicer
  /** the slicer's Filter folders bar */
  readonly folderFilter: SearchFilterBar
  readonly tasks: ListPane
  readonly workfiles: ListPane

  constructor(readonly page: Page) {
    this.slicer = new HierarchySlicer(page)
    this.folderFilter = new SearchFilterBar(page)
    this.tasks = new ListPane(page, 'Tasks')
    this.workfiles = new ListPane(page, 'Workfiles')
  }

  async goto(project: string) {
    await this.page.goto(`/projects/${project}/workfiles`)
    await expect(this.slicer.searchButton()).toBeVisible({ timeout: 30_000 })
  }

  row(text: string): Locator {
    return this.page.getByRole('row').filter({ hasText: text })
  }

  /** The empty space below the rows of the task list */
  async clickBelowTasks() {
    const list = this.tasks.root
    const box = (await list.boundingBox())!
    await list.click({ position: { x: box.width / 2, y: box.height - 20 } })
  }

  async openTask(folderLabel: string, taskLabel: string) {
    await this.slicer.row(folderLabel).click()
    await expect(this.row(taskLabel)).toBeVisible()
    await this.row(taskLabel).click()
  }

  /** Opens "Detail" ("Workfile detail" for a workfile) from the row's menu and returns the dialog */
  async openDetail(row: Locator, entityType: 'task' | 'workfile') {
    await row.click({ button: 'right' })
    await menuItem(this.page, entityType === 'workfile' ? 'Workfile detail' : 'Detail').click()
    const detail = dialog(this.page, `${entityType} detail`)
    await expect(detail).toBeVisible()
    return detail
  }

  /** The details panel of the picked workfile */
  get details() {
    return this.page
      .locator('.tabbed-panel')
      .filter({ has: this.page.getByText(/^Workfile( ·)?$/) })
  }

  /** A row of the workfile details, by its label */
  detailsRow(label: string): Locator {
    return this.details.getByText(label, { exact: true }).locator('xpath=../..').first()
  }

  /** The workfile details' "Path" row, after picking `siteId` in "Path for site" */
  async pathForSite(siteId: string): Promise<Locator> {
    await this.details.locator('.dropdown').filter({ hasText: 'Select a site' }).click()
    await this.page.locator('.options').getByText(siteId, { exact: true }).click()
    return this.detailsRow('Path')
  }

  /** Delete file in the workfile's menu, which asks first */
  async askDeleteWorkfile(name: string) {
    await this.row(name).click({ button: 'right' })
    await menuItem(this.page, 'Delete file').click()
  }

  async deleteWorkfile(name: string) {
    await this.askDeleteWorkfile(name)
    const confirm = confirmDialog(this.page)
    await expect(confirm).toContainText(name)
    await confirm.getByRole('button', { name: 'Delete' }).click()
    await expect(toast(this.page, `${name} deleted`)).toBeVisible()
  }
}
