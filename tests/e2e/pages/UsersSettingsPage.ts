import { expect, Page } from '@playwright/test'
import { dialog, formRow, menuItem, runPrefix, switchBody, toast } from '@ynput/ayon-e2e'
import { ImportDialog } from './ImportDialog'
import { SearchFilterBar } from './SearchFilterBar'

/** /settings/users */
export class UsersSettingsPage {
  readonly filterBar: SearchFilterBar

  constructor(readonly page: Page) {
    this.filterBar = new SearchFilterBar(page)
  }

  /**
   * Opens the page filtered to the users this run created. The table only renders the rows in
   * view, so on a server with many users the others are not in the page.
   */
  async goto({ filter = runPrefix() }: { filter?: string } = {}) {
    await this.resetView()
    await this.page.goto('/settings/users')
    await this.expectLoaded()
    // another worker can have changed the view of this user in the meantime
    await this.filter(filter)
  }

  async expectLoaded() {
    await expect(this.filterBar.root).toBeVisible({ timeout: 30_000 })
    await expect(this.table).toBeVisible()
    await this.expectUpToDate()
  }

  /** The table shows what the server found for its filter and sort */
  async expectUpToDate() {
    // the table's own grid has no busy state, the element around it does
    await expect(this.page.locator('[aria-busy="true"]').filter({ has: this.table })).toHaveCount(
      0,
      { timeout: 30_000 },
    )
  }

  /** The page opens with the working view of the signed-in user, which keeps the last filter */
  async resetView() {
    const views = '/api/views/users'
    const working = await this.page.request.post(views, {
      data: { label: 'Working', working: true, settings: {} },
    })
    expect(working.ok(), await working.text()).toBe(true)
    const { id } = await working.json()
    const selected = await this.page.request.post(`${views}/default`, { data: { viewId: id } })
    expect(selected.ok(), await selected.text()).toBe(true)
  }

  get table() {
    return this.page.getByRole('grid', { name: 'Users' })
  }

  header(name: string) {
    return this.table
      .getByRole('columnheader')
      .filter({ has: this.page.getByText(name, { exact: true }) })
  }

  async sort(header: string, direction: string) {
    const column = this.header(header)
    // the sort button shows on hover
    await column.hover()
    await column.getByRole('button', { name: 'sort' }).click()
    await expect(column).toHaveAttribute('aria-sort', direction)
    await this.expectUpToDate()
  }

  async hideColumn(header: string) {
    const column = this.header(header)
    // the menu button shows on hover
    await column.hover()
    await column.getByRole('button', { name: 'more_horiz' }).click()
    await menuItem(this.page, 'Hide column').click()
    await expect(column).toHaveCount(0)
  }

  /** Customize > Columns > Add column; leaves the settings panel closed */
  async showColumns(...titles: string[]) {
    await this.addColumns(titles)
  }

  /** Customize > Columns > Add column > Attributes; leaves the settings panel closed */
  async showAttributeColumns(...titles: string[]) {
    await this.addColumns(titles, 'Attributes')
  }

  private async addColumns(titles: string[], submenu?: string) {
    const customize = this.page.getByRole('button', { name: 'settings Customize', exact: true })
    await customize.click()
    // FLAG: the entries of the settings panel have no role
    await this.page.locator('.setting-option').filter({ hasText: 'Columns' }).click()
    await this.page.getByRole('button', { name: 'Add column' }).click()
    if (submenu) await menuItem(this.page, submenu).hover()
    for (const title of titles) await menuItem(this.page, title).click()
    for (const title of titles) await expect(this.header(title)).toBeVisible()
    // items toggle without closing the menu: Escape closes the submenu, then the menu
    if (submenu) await this.page.keyboard.press('Escape')
    await this.page.keyboard.press('Escape')
    await customize.click()
  }

  // FLAG: the views button is an icon in the page tab, not a button
  private get viewsButton() {
    return this.page.locator('#users-views-portal > *')
  }

  private async openViews() {
    await this.viewsButton.click()
  }

  /** Saves the current filter, sort and columns as a new view, which is then the selected one */
  async createView(name: string) {
    await this.openViews()
    await this.page.getByText('Create new view', { exact: true }).click()
    const form = dialog(this.page, 'Create new view')
    const create = form.getByRole('button', { name: 'Create' })
    // the form resets once it has loaded who the view can be shared with
    await expect(async () => {
      await form.locator('input').first().fill(name)
      await expect(create).toBeEnabled({ timeout: 1000 })
      await create.click({ timeout: 1000 })
    }).toPass()
    await expect(form).toBeHidden()
    await expect(this.viewsButton).toHaveAttribute('data-tooltip', new RegExp(name))
    await this.page.keyboard.press('Escape')
    await expect(this.page.getByText('Create new view', { exact: true })).toHaveCount(0)
  }

  /** The reset button of the working view */
  async resetToDefault() {
    await this.openViews()
    await this.page.getByRole('button', { name: 'restart_alt', exact: true }).click()
    await this.page.keyboard.press('Escape')
    await this.expectUpToDate()
  }

  async selectView(name: string) {
    await this.openViews()
    // FLAG: the views menu has no role; it comes after the button, which can show the same name
    await this.page.getByText(name, { exact: true }).last().click()
    await this.expectUpToDate()
  }

  async columnNames() {
    return this.table.getByRole('columnheader').locator('.th-content').allTextContents()
  }

  async reorderColumn(source: string, target: string) {
    // dnd-kit starts a drag after some movement, so not dragTo()
    const to = await this.header(target).boundingBox()
    await this.header(source).hover()
    await this.page.mouse.down()
    await this.page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height / 2, { steps: 15 })
    await this.page.mouse.up()
  }

  async columnWidth(name: string) {
    return Math.round((await this.header(name).boundingBox())!.width)
  }

  /** Drags the right edge of a column's header by `x` pixels */
  async resizeColumn(name: string, x: number) {
    // FLAG: the edge has no role or name, so it is found by its class
    const edge = (await this.header(name).locator('.resize-handle').boundingBox())!
    const from = { x: edge.x + edge.width / 2, y: edge.y + edge.height / 2 }
    await this.page.mouse.move(from.x, from.y)
    await this.page.mouse.down()
    await this.page.mouse.move(from.x + x, from.y, { steps: 10 })
    await this.page.mouse.up()
  }

  async visibleNames() {
    const column = (await this.columnNames()).indexOf('Username') + 1
    return this.table.locator(`tbody tr td:nth-child(${column})`).allInnerTexts()
  }

  /** Import / Export > Import: the import wizard for users (admins only) */
  async openImport() {
    await this.page.getByTestId('table-import-export').click()
    await this.page.getByTestId('import-file').click()
    const wizard = new ImportDialog(this.page, /^Import users/)
    await expect(wizard.root).toBeVisible()
    return wizard
  }

  /** Runs a one-user CSV through the wizard up to its preview, which must update that user, then closes it */
  async previewImport(name: string, buffer: Buffer) {
    const wizard = await this.openImport()
    await wizard.upload({ name, mimeType: 'text/csv', buffer }, { rows: 1 })
    await wizard.continueToValues()
    await wizard.continueToPreview({ updated: 1, errors: 0 })
    await wizard.dismiss()
  }

  /** The cell of user `name` in the column `header` */
  async cell(name: string, header: string) {
    const index = (await this.columnNames()).indexOf(header)
    expect(index, `the users table has no "${header}" column`).toBeGreaterThanOrEqual(0)
    return this.row(name).getByRole('gridcell').nth(index)
  }

  async filter(text: string) {
    await this.filterBar.clear()
    if (text) {
      await this.filterBar.search(text)
      await expect(this.filterBar.root.locator('.search-filter-item')).toContainText(text)
    }
    // the list of filters stays open, over the table
    await this.filterBar.close()
    await this.expectUpToDate()
  }

  row(name: string) {
    return this.page.getByRole('row').filter({ hasText: name })
  }

  async expectSelected(name: string, selected = true) {
    await expect(this.row(name)).toHaveAttribute('aria-selected', String(selected))
  }

  async expectOnlySelected(selected: string[], notSelected: string[]) {
    for (const name of selected) await this.expectSelected(name)
    for (const name of notSelected) await this.expectSelected(name, false)
  }

  async select(name: string) {
    await this.row(name).click()
    await this.expectSelected(name)
  }

  async addToSelection(name: string) {
    await this.row(name).click({ modifiers: ['ControlOrMeta'] })
    await this.expectSelected(name)
  }

  async openContextMenu(name: string) {
    await this.row(name).click({ button: 'right' })
    await expect(menuItem(this.page, 'Delete selected')).toBeVisible()
  }

  async createUser({ name, password }: { name: string; password: string }) {
    await this.page.getByRole('button', { name: 'Add New User' }).click()
    const newUser = dialog(this.page, 'Create New User')
    await expect(newUser).toBeVisible()
    await newUser.getByPlaceholder('No spaces allowed').fill(name)
    // FLAG: the form labels are not associated with their inputs, so the password fields are found by type
    await newUser.locator('input[type="password"]').nth(0).fill(password)
    await newUser.locator('input[type="password"]').nth(1).fill(password)
    await newUser.getByRole('button', { name: 'Create and close' }).click()
    await expect(toast(this.page, 'User created')).toBeVisible()
    await expect(newUser).toBeHidden()
  }

  /** "Delete selected" in the open context menu of `name`, which is the only user it deletes */
  async deleteUserFromMenu(name: string) {
    await menuItem(this.page, 'Delete selected').click()
    const confirm = dialog(this.page, `Delete ${name}`)
    await expect(confirm).toBeVisible()
    await confirm.getByTestId('delete-user-dialog-input').fill(name)
    await confirm.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(toast(this.page, 'Deleted 1 user(s)')).toBeVisible()
  }

  async deleteSelectedUsers(rightClicked: string, count: number) {
    await this.openContextMenu(rightClicked)
    await menuItem(this.page, 'Delete selected').click()
    const confirm = dialog(this.page, `Delete ${count} Users`)
    await expect(confirm).toBeVisible()
    await confirm.getByTestId('delete-user-dialog-input').fill('delete selected')
    await confirm.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(toast(this.page, `Deleted ${count} user(s)`)).toBeVisible()
  }

  /** "Set password" in the open context menu of `name` */
  async setPasswordFromMenu(name: string, password: string) {
    await menuItem(this.page, 'Set password').click()
    const setPassword = dialog(this.page, `Set password for: ${name}`)
    await expect(setPassword).toBeVisible()
    // FLAG: the form labels are not associated with their inputs, so the password fields are found by type
    await setPassword.locator('input[type="password"]').nth(0).fill(password)
    await setPassword.locator('input[type="password"]').nth(1).fill(password)
    await setPassword.getByRole('button', { name: 'Set Password' }).click()
    await expect(toast(this.page, 'Password changed')).toBeVisible()
    await expect(setPassword).toBeHidden()
  }

  // FLAG: the details of a service user have no labels, so the field is found by its value
  /** A service user's API key: its preview, or "Generate new key..." without one */
  apiKeyField(value: string) {
    return this.page.locator(`input[value="${value}"]`)
  }

  async askDeleteApiKey() {
    await this.page.getByRole('button', { name: 'delete', exact: true }).click()
  }

  get activeRow() {
    return formRow(this.page, 'User active')
  }

  async setActive(active: boolean) {
    const checkbox = this.activeRow.getByRole('checkbox')
    await expect(checkbox).toBeChecked({ checked: !active })
    await switchBody(this.activeRow).click()
    await expect(checkbox).toBeChecked({ checked: active })
  }

  accessLevelButton(level: 'User' | 'Manager' | 'Admin') {
    return formRow(this.page, 'Access level').getByRole('button', { name: level })
  }

  async setAccessLevel(level: 'User' | 'Manager' | 'Admin') {
    const button = this.accessLevelButton(level)
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
  }

  async save() {
    await this.page.getByRole('button', { name: 'Save selected users' }).click()
    await expect(toast(this.page, /Updated users? successfully/)).toBeVisible()
  }
}
