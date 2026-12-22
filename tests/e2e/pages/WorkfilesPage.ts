import { expect, Locator, Page } from '@playwright/test'
import { confirmDialog, dialog, menuItem, toast } from '@ynput/ayon-e2e'
import { ProjectsManagerPage } from './ProjectsManagerPage'

export class WorkfilesPage {
  constructor(readonly page: Page) {}

  async goto(project: string) {
    await this.page.goto(`/projects/${project}/workfiles`)
    await expect(this.page.getByPlaceholder('Filter folders')).toBeVisible({ timeout: 30_000 })
  }

  /**
   * Opens the page from Manage projects.
   * FLAG: opened directly, the folder type filter can have no types: only the query behind Manage
   * projects > Roots fills `state.project.foldersOrder`, for the projects opened after it has loaded
   */
  async gotoFromProjectsManager(project: string) {
    const manager = new ProjectsManagerPage(this.page)
    await manager.goto('roots')
    await expect(
      this.page.getByText('No sites found').or(this.page.locator('form')).first(),
    ).toBeVisible({ timeout: 30_000 })
    await manager.openProject(project)
    await this.page.getByRole('link', { name: 'Workfiles', exact: true }).click()
    await expect(this.page.getByPlaceholder('Filter folders')).toBeVisible({ timeout: 30_000 })
  }

  // FLAG: the filter has no label, and its placeholder is gone once a type is picked
  private get folderTypes() {
    return this.page
      .locator(':has(> .dropdown)')
      .filter({ has: this.page.getByPlaceholder('Filter folders') })
      .locator('.dropdown')
  }

  /** Ticks or unticks options of the folder type filter ("Select All" is one too) */
  async toggleFolderTypes(...labels: string[]) {
    await this.folderTypes.click()
    for (const label of labels) {
      await this.page.locator('.options').getByText(label, { exact: true }).click()
    }
    // the filter applies when it closes
    await this.page.getByPlaceholder('Filter folders').click()
    await expect(this.page.locator('.options')).toBeHidden()
  }

  async clearFolderTypes() {
    await this.folderTypes.locator('[data-tooltip="Clear folder types"]').click()
    await expect(this.folderTypes).toContainText('Folder types')
  }

  row(text: string): Locator {
    return this.page.getByRole('row').filter({ hasText: text })
  }

  // FLAG: the arrow that opens a row is an icon without a role or name
  expander(row: Locator): Locator {
    return row.getByText(/^(chevron_right|expand_more)$/)
  }

  /** The empty space below the rows of the task list */
  async clickBelowTasks() {
    const list = this.page.getByRole('main').getByText('Tasks', { exact: true }).locator('xpath=..')
    const box = (await list.boundingBox())!
    await list.click({ position: { x: box.width / 2, y: box.height - 20 } })
  }

  async openTask(folderLabel: string, taskLabel: string) {
    await this.row(folderLabel).click()
    await expect(this.row(taskLabel)).toBeVisible()
    await this.row(taskLabel).click()
  }

  /** Opens "Detail" ("Workfile detail" for a workfile) from the row's menu and returns the dialog */
  async openDetail(row: Locator, entityType: 'folder' | 'task' | 'workfile') {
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
