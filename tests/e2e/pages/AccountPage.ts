import { expect, Locator, Page } from '@playwright/test'
import { dialog, toast } from '@ynput/ayon-e2e'

export class AccountPage {
  constructor(readonly page: Page) {}

  async goto() {
    await this.page.goto('/account/profile')
    await expect(this.input('Username')).not.toHaveValue('', { timeout: 30_000 })
  }

  // FLAG: FormRow labels are plain divs not associated with their inputs, so `getByLabel` does not work
  field(label: string): Locator {
    return this.page
      .locator('main .label', { hasText: new RegExp(`^${label}$`) })
      .locator('xpath=following-sibling::*[1]')
  }

  input(label: string): Locator {
    return this.field(label).locator('input').first()
  }

  get saveButton() {
    return this.page.getByRole('button', { name: 'Save profile' })
  }

  async setFullName(fullName: string) {
    await this.input('Full name').fill(fullName)
    await this.saveButton.click()
    await expect(toast(this.page, 'Profile updated')).toBeVisible()
  }

  async changePassword(name: string, password: string) {
    await this.field('Password').getByRole('button', { name: 'edit' }).click()
    const setPassword = dialog(this.page, `Set password for: ${name}`)
    await expect(setPassword).toBeVisible()
    // FLAG: both inputs have id="password" and their labels are not associated with them
    await setPassword.locator('input[type="password"]').nth(0).fill(password)
    await setPassword.locator('input[type="password"]').nth(1).fill(password)
    await setPassword.getByRole('button', { name: 'Set Password' }).click()
    await expect(toast(this.page, 'Password changed')).toBeVisible()
    await expect(setPassword).toBeHidden()
  }

  async gotoSessions() {
    await this.page.goto('/account/sessions')
    await expect(this.sessions.getByRole('button', { name: 'Invalidate' }).first()).toBeVisible({
      timeout: 30_000,
    })
  }

  get sessions() {
    return this.page.getByRole('grid', { name: 'Sessions' })
  }

  session(device: string) {
    return this.sessions
      .getByRole('row')
      .filter({ has: this.page.getByRole('gridcell', { name: device, exact: true }) })
  }

  sessionsHeader(name: string) {
    return this.sessions
      .getByRole('columnheader')
      .filter({ has: this.page.getByText(name, { exact: true }) })
  }

  async sortSessions(header: string) {
    const column = this.sessionsHeader(header)
    // the sort button shows on hover
    await column.hover()
    await column.getByRole('button', { name: 'sort' }).click()
  }

  /** Drags the edge between the column and the next one */
  async widenSessionsColumn(header: string, by: number) {
    const { x, y, width, height } = (await this.sessionsHeader(header).boundingBox())!
    await this.page.mouse.move(x + width - 2, y + height / 2)
    await this.page.mouse.down()
    await this.page.mouse.move(x + width - 2 + by, y + height / 2, { steps: 10 })
    await this.page.mouse.up()
  }
}
