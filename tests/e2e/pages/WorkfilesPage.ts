import { expect, Locator, Page } from '@playwright/test'
import { confirmDialog, dialog, menuItem, toast } from '@ynput/ayon-e2e'
import { HierarchySlicer } from './HierarchySlicer'
import { SearchFilterBar } from './SearchFilterBar'

export class WorkfilesPage {
  readonly slicer: HierarchySlicer
  /** the slicer's Filter folders bar */
  readonly folderFilter: SearchFilterBar

  constructor(readonly page: Page) {
    this.slicer = new HierarchySlicer(page)
    this.folderFilter = new SearchFilterBar(page)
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
    const list = this.page.getByRole('main').getByText('Tasks', { exact: true }).locator('xpath=..')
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

  /** The workfile details' "Path" value, after picking `siteId` in "Path for site" */
  async pathForSite(siteId: string): Promise<Locator> {
    const label = this.page.getByText('Path for site', { exact: true })
    await label.locator('..').locator('.dropdown').click()
    await this.page.locator('.options').getByText(siteId, { exact: true }).click()
    return this.page.getByText('Path', { exact: true }).locator('..')
  }

  async deleteWorkfile(name: string) {
    await this.row(name).click({ button: 'right' })
    await menuItem(this.page, 'Delete file').click()
    const confirm = confirmDialog(this.page)
    await expect(confirm).toContainText(name)
    await confirm.getByRole('button', { name: 'Delete' }).click()
    await expect(toast(this.page, `${name} deleted`)).toBeVisible()
  }
}
