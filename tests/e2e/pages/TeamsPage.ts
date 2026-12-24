import { expect, Page } from '@playwright/test'
import { confirmDialog, dialog, formRow, menuItem, switchBody, toast } from '@ynput/ayon-e2e'

export class TeamsPage {
  constructor(readonly page: Page) {}

  async goto(project: string) {
    await this.page.goto(`/manageProjects/teams?project=${project}`)
    await expect(this.createButton).toBeVisible()
  }

  // icon-only buttons in the headers of the lists
  get createButton() {
    return this.page.locator('button[data-tooltip="Create team"]')
  }

  async toggleMembersOnly() {
    await this.page.locator('button[data-pin-id="members-only"]').click()
  }

  async searchUsers(text: string) {
    await this.page.locator('button[data-tooltip="Search users"]').click()
    await this.page.getByPlaceholder('Search', { exact: true }).fill(text)
  }

  teamRow(name: string) {
    return this.page.getByRole('grid', { name: 'Teams' }).getByRole('row', { name, exact: true })
  }

  // without the row of column headers
  get userRows() {
    return this.page
      .getByRole('grid', { name: 'Users' })
      .getByRole('row')
      .filter({ has: this.page.getByRole('gridcell') })
  }

  userRow(name: string) {
    return this.userRows.filter({ hasText: name })
  }

  /** The sort button in a column title of the users, which shows on hover */
  async sortUsers(column: string, direction: 'ascending' | 'descending') {
    const header = this.page
      .getByRole('grid', { name: 'Users' })
      .getByRole('columnheader')
      .filter({ has: this.page.getByText(column, { exact: true }) })
    await header.hover()
    await header.getByRole('button', { name: 'sort' }).click()
    await expect(header).toHaveAttribute('aria-sort', direction)
  }

  async selectTeam(name: string) {
    await this.teamRow(name).click()
    await expect(this.teamRow(name)).toHaveAttribute('aria-selected', 'true')
  }

  async selectUser(name: string) {
    await this.userRow(name).click()
    await expect(this.userRow(name)).toHaveAttribute('aria-selected', 'true')
  }

  async addUserToSelection(name: string) {
    await this.userRow(name).click({ modifiers: ['ControlOrMeta'] })
    await expect(this.userRow(name)).toHaveAttribute('aria-selected', 'true')
  }

  async selectUsersUpTo(name: string) {
    await this.userRow(name).click({ modifiers: ['Shift'] })
    await expect(this.userRow(name)).toHaveAttribute('aria-selected', 'true')
  }

  /** Give the selected users a role that a member of the team already has */
  async addRole(role: string) {
    await formRow(this.page, 'Roles').locator('.dropdown').click()
    await this.page.locator(`.options [data-value="${role}"]`).click()
    await this.page.keyboard.press('Escape')
    await expect(this.page.locator('.options')).toBeHidden()
  }

  async openUserMenu(user: string) {
    await this.userRow(user).click({ button: 'right' })
    await expect(menuItem(this.page, 'Add to team')).toBeVisible()
  }

  async addUserToSelectedTeam(user: string, team: string) {
    await this.openUserMenu(user)
    await menuItem(this.page, `Add to ${team}`).click()
  }

  get leaderRow() {
    return formRow(this.page, 'Leader')
  }

  async setLeader(leader: boolean) {
    const checkbox = this.leaderRow.getByRole('checkbox')
    await expect(checkbox).toBeChecked({ checked: !leader })
    await expect(checkbox).toBeEnabled()
    await switchBody(this.leaderRow).click()
    await expect(checkbox).toBeChecked({ checked: leader })
  }

  async openTeamMenu(name: string) {
    await this.teamRow(name).click({ button: 'right' })
    await expect(menuItem(this.page, 'Duplicate team')).toBeVisible()
  }

  async duplicateFromMenu(source: string, newName: string) {
    await menuItem(this.page, 'Duplicate team').click()
    const duplicate = dialog(this.page, `Duplicate team - ${source}`)
    await expect(duplicate).toBeVisible()
    await duplicate.getByPlaceholder('New team name...').fill(newName)
    await duplicate.getByRole('button', { name: 'Create' }).click()
    await expect(toast(this.page, `Created ${newName}`)).toBeVisible()
    await expect(duplicate).toBeHidden()
  }

  async deleteFromMenu() {
    await menuItem(this.page, 'Delete team').click()
    await confirmDialog(this.page).getByRole('button', { name: 'Delete' }).click()
  }
}
