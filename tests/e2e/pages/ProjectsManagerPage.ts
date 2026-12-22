import { expect, Page } from '@playwright/test'
import { confirmDialog, dialog, menuItem, runPrefix, toast } from '@ynput/ayon-e2e'
import { ProjectsList } from './ProjectsList'
import { SettingsEditor } from './SettingsEditor'

/** /manageProjects — project list on the left, anatomy/settings/permissions tabs on the right */
export class ProjectsManagerPage {
  readonly projects: ProjectsList
  readonly anatomy: SettingsEditor

  constructor(readonly page: Page) {
    this.projects = new ProjectsList(page)
    this.anatomy = new SettingsEditor(page)
  }

  async goto(tab = 'anatomy', project?: string) {
    await this.page.goto(`/manageProjects/${tab}${project ? `?project=${project}` : ''}`)
  }

  projectRow(name: string) {
    return this.projects.row(name)
  }

  async createProject({ label, code }: { label: string; code?: string }) {
    await this.page.getByRole('button', { name: 'add', exact: true }).first().click()
    const createDialog = dialog(this.page, 'Create a new project')
    await expect(createDialog).toBeVisible()
    // the project name is generated from the label
    await createDialog.getByLabel('Project label').fill(label)
    if (code) await createDialog.getByPlaceholder('Project code').fill(code)
    // "Create Project" ignores clicks until the anatomy editor has loaded
    await expect(createDialog.getByRole('heading', { name: 'Entity Naming' })).toBeVisible()
    await createDialog.getByRole('button', { name: 'Create Project' }).click()
    // deploying a project creates a database schema, which can take a while on a busy server
    await expect(toast(this.page, `Project ${label} created`)).toBeVisible({ timeout: 30_000 })
    await expect(createDialog).toBeHidden()
  }

  async openProject(name: string) {
    await this.projects.openContextMenu(name)
    await menuItem(this.page, 'Open').click()
    await expect(this.page).toHaveURL(new RegExp(`/projects/${name}/`))
  }

  async archiveProject(name: string) {
    await this.projects.openContextMenu(name)
    await menuItem(this.page, 'Archive').click()
  }

  /** Archived projects are hidden from the list until this is toggled on */
  async showArchived() {
    await this.page.getByRole('button', { name: 'more_horiz' }).first().click()
    await menuItem(this.page, 'Show archived').click()
  }

  /** Projects must be archived before they can be deleted */
  async deleteProject(name: string) {
    await this.projects.openContextMenu(name)
    await menuItem(this.page, 'Delete').click()
    const confirm = confirmDialog(this.page)
    await expect(confirm).toContainText(name)
    await confirm.getByRole('button', { name: 'Delete' }).click()
    await expect(toast(this.page, `Project: ${name} deleted`)).toBeVisible()
  }

  async activateProject(name: string) {
    await this.projects.openContextMenu(name)
    await menuItem(this.page, 'Activate').click()
  }

  async renameProject(name: string, label: string) {
    await this.projects.openContextMenu(name)
    await menuItem(this.page, 'Rename project').click()
    const input = this.page.getByPlaceholder('Project label')
    await expect(input).toBeFocused()
    await input.fill(label)
    await input.press('Enter')
    await expect(input).toBeHidden()
  }

  async saveAnatomy() {
    await this.page.getByRole('button', { name: 'Save changes' }).click()
    await expect(toast(this.page, 'Anatomy saved')).toBeVisible()
  }

  /** The access tab with only the users of this run: the table renders the rows in view */
  async gotoProjectAccess(project: string) {
    await this.goto('projectAccess', project)
    await expect(this.accessUsersTable).toBeVisible()
    const search = this.page.locator('.search-filter').getByRole('textbox')
    await search.fill(runPrefix())
    // Enter keeps the text as a filter and closes the list of options over the table
    await search.press('Enter')
    await expect(this.accessUserRow(runPrefix()).first()).toBeVisible()
  }

  get accessUsersTable() {
    return this.page.getByRole('grid', { name: 'All users' })
  }

  accessUserRow(user: string) {
    return this.accessUsersTable.getByRole('row').filter({ hasText: user })
  }

  async expectAccessUserSelected(user: string, selected = true) {
    await expect(this.accessUserRow(user)).toHaveAttribute('aria-selected', String(selected))
  }

  /** A user in the list of an access group; the group has no list while nobody is in it */
  accessGroupUserRow(accessGroup: string, user: string) {
    return this.page
      .getByRole('grid', { name: `Users with ${accessGroup} access` })
      .getByRole('row')
      .filter({ hasText: user })
  }

  async selectAccessGroupUser(accessGroup: string, user: string) {
    const row = this.accessGroupUserRow(accessGroup, user)
    // the left edge: hovering shows the row's "Add more" and "Remove" buttons from its middle on
    await row.click({ position: { x: 12, y: 12 } })
    await expect(row).toHaveAttribute('aria-selected', 'true')
  }

  async selectAccessUser(user: string) {
    await this.accessUserRow(user).click()
    await this.expectAccessUserSelected(user)
  }

  async openAccessUserMenu(user: string) {
    await this.accessUserRow(user).click({ button: 'right' })
    await expect(menuItem(this.page, 'Add access')).toBeVisible()
  }

  async addProjectAccess(user: string, accessGroup: string) {
    await this.openAccessUserMenu(user)
    await this.addProjectAccessFromMenu(user, accessGroup)
  }

  /** "Add access" in the open context menu of `user` */
  async addProjectAccessFromMenu(user: string, accessGroup: string) {
    await menuItem(this.page, 'Add access').click()
    await this.pickAccessGroup(user, accessGroup)
  }

  /** Picks the access group in the open "Add access" dialog of `user` and saves */
  async pickAccessGroup(user: string, accessGroup: string) {
    const addAccess = dialog(this.page, `Add access for ${user}`)
    await expect(addAccess).toBeVisible()
    const group = addAccess.getByTestId(`access-group-${accessGroup}`)
    await group.click()
    // FLAG: the access group items are plain divs; being picked is only the `selected` class
    await expect(group).toHaveClass(/\bselected\b/)
    await addAccess.getByRole('button', { name: 'Save' }).click()
    await expect(toast(this.page, 'Access added')).toBeVisible()
    await expect(addAccess).toBeHidden()
  }
}
