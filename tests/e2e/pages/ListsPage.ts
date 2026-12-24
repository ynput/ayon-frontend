import { expect, Locator, Page } from '@playwright/test'
import { confirmDialog, dialog, menuItem, toast } from '@ynput/ayon-e2e'
import { AyonApi } from '../support/api'
import { ImportDialog } from './ImportDialog'

/** The import wizard opened from the lists page (import context `entity_list_item`) */
export class ListImportDialog extends ImportDialog {
  get newListLabel() {
    return this.root.getByPlaceholder('List name')
  }

  /** What the list an import creates lists */
  async setNewListType(entityType: 'Folders' | 'Tasks' | 'Products' | 'Versions') {
    // FLAG: the option buttons' names start with their icon ligature
    const option = this.root.getByRole('button', { name: new RegExp(`^\\w+ ${entityType}$`) })
    await option.click()
    await expect(option).toHaveClass(/selected/)
  }

  /** After an import that created a list: open it and close the wizard */
  async openNewList() {
    await this.root.getByRole('button', { name: /^\w+ Open the new list$/ }).click()
    await expect(this.root).toBeHidden()
  }
}

/** /projects/:project/lists, and /projects/:project/reviews for review sessions */
export class ListsPage {
  constructor(readonly page: Page) {}

  async goto(project: string, page: 'lists' | 'reviews' = 'lists') {
    await this.page.goto(`/projects/${project}/${page}`)
    await expect(this.addListButton).toBeVisible({ timeout: 30_000 })
  }

  get addListButton() {
    return this.page.locator('button.add-list')
  }

  listRow(label: string) {
    return this.page.getByRole('row').filter({ hasText: label }).first()
  }

  listRows(text: string) {
    return this.page.getByRole('row').filter({ hasText: text })
  }

  async sortLists(option: string) {
    await this.headerMenu('Sort lists')
    await menuItem(this.page, option).click()
  }

  // the direction is the first item of the sort menu
  async flipSortDirection(to: 'Ascending' | 'Descending') {
    await this.headerMenu('Sort lists')
    await menuItem(this.page, `Sort ${to.toLowerCase()}`).click()
  }

  async createList({ label, entityType }: { label: string; entityType?: string }) {
    await this.addListButton.click()
    await this.submitNewListDialog({ label, entityType })
  }

  async submitNewListDialog({ label, entityType }: { label: string; entityType?: string }) {
    const newList = dialog(this.page, 'Create New List')
    await expect(newList).toBeVisible()
    await newList.getByLabel('List label').fill(label)
    if (entityType) {
      // FLAG: <label for="entityType"> points at nothing, the Dropdown has no matching id
      await newList.locator('label[for="entityType"] + *').getByRole('button').click()
      await this.page.locator(`.options [data-value="${entityType}"]`).click()
    }
    await newList.getByRole('button', { name: 'Create list' }).click()
    await expect(newList).toBeHidden()
  }

  async renameList(label: string, newLabel: string) {
    await this.listRow(label).click({ button: 'right' })
    await menuItem(this.page, 'Rename list').click()
    // the only input inside a table row is the rename input
    const input = this.page.getByRole('row').getByRole('textbox')
    await expect(input).toBeFocused()
    await input.fill(newLabel)
    await input.press('Enter')
    await expect(input).toBeHidden()
  }

  async openList(label: string) {
    await this.listRow(label).click()
    await expect(this.itemsTable).toBeVisible()
  }

  get itemsTable() {
    return this.page.getByTestId('list-items-table').getByRole('table')
  }

  itemNameCell(label: string) {
    return this.itemsTable.locator('td.name').filter({ hasText: label })
  }

  /** Remove from list in the item's menu, which asks first */
  async askRemoveItem(label: string) {
    const cell = this.itemNameCell(label)
    await cell.click()
    await cell.click({ button: 'right' })
    await menuItem(this.page, 'Remove from list').click()
  }

  async removeItem(label: string) {
    await this.askRemoveItem(label)
    await confirmDialog(this.page).getByRole('button', { name: 'Remove' }).click()
    await expect(toast(this.page, 'Deleted 1 item from list')).toBeVisible()
  }

  async openDetails(label: string) {
    await this.listRow(label).dblclick()
    await expect(this.page.getByRole('heading', { name: label, level: 2 })).toBeVisible()
  }

  detail(name: string) {
    return this.page.getByText(name, { exact: true }).locator('xpath=following-sibling::*[1]')
  }

  async deleteList(label: string) {
    await this.listRow(label).click({ button: 'right' })
    await menuItem(this.page, 'Delete').click()
    await confirmDialog(this.page).getByRole('button', { name: 'Delete' }).click()
    await expect(toast(this.page, `list "${label}" deleted`)).toBeVisible()
  }

  async selectListRow(label: string, { add = false } = {}) {
    await this.listRow(label).click({ modifiers: add ? ['ControlOrMeta'] : [] })
    // FLAG: SimpleTable rows have no aria-selected; being selected is a class of the cell content
    await expect(this.listRow(label).locator('.selected')).toBeVisible()
  }

  async rowMenu(label: string, item: string) {
    await this.listRow(label).click({ button: 'right' })
    await menuItem(this.page, item).click()
  }

  async headerMenu(item: string) {
    // FLAG: the header buttons are icon-only, and the top nav has a second "more_horiz" button
    await this.page.locator('button.list-menu').click()
    await menuItem(this.page, item).click()
  }

  async search(text: string) {
    // FLAG: icon-only button ("search"); the items toolbar has a "Search and filter" box as well
    await this.page.locator('button.search-lists').click()
    await this.page.getByPlaceholder('Search', { exact: true }).fill(text)
  }

  folderDialog(header: string | RegExp = /^(Create|Edit) Folder/) {
    return dialog(this.page, header)
  }

  async submitFolderDialog(label: string, header?: string | RegExp) {
    const folderDialog = this.folderDialog(header)
    await expect(folderDialog).toBeVisible()
    // FLAG: the dialog's "Label" is not associated with its input
    await folderDialog.getByPlaceholder('Enter folder label').fill(label)
    await folderDialog.getByRole('button', { name: /(Create|Save) folder$/ }).click()
    await expect(folderDialog).toBeHidden()
  }

  folderExpander(label: string) {
    // FLAG: icon-only button, its name is the icon ligature
    return this.listRow(label).getByRole('button', { name: /^(chevron_right|expand_more)$/ })
  }

  async setFolderExpanded(label: string, expanded: boolean) {
    const expander = this.folderExpander(label)
    const icon = expanded ? 'expand_more' : 'chevron_right'
    if ((await expander.textContent())?.trim() !== icon) await expander.click()
    await expect(expander).toHaveText(icon)
  }

  async moveTo(folderLabel: string) {
    const moveDialog = dialog(this.page, /^Move (list|folder|\d+ lists|\d+ folders)/)
    await expect(moveDialog).toBeVisible()
    await moveDialog.getByRole('row').filter({ hasText: folderLabel }).click()
    await moveDialog.getByRole('button', { name: 'Move', exact: true }).click()
    await expect(moveDialog).toBeHidden()
  }

  // the tab buttons by their tab ids, whatever their labels and icons
  async detailsTab(tab: 'Details' | 'Share') {
    const ids = { Details: 'details', Share: 'access' }
    await this.page
      .getByTestId('list-details-panel')
      .getByTestId(`list-details-tab-${ids[tab]}`)
      .click()
  }

  // FLAG: the share form (a powerpack module) has no roles, rows are found by their label element
  accessRow(label: string) {
    return this.page.locator('.title-label', { hasText: label }).locator('xpath=..')
  }

  async setAccessLevel(label: string, level: 'No access' | 'Viewer' | 'Editor' | 'Admin') {
    await this.accessRow(label)
      .getByRole('button', { name: /No access|Viewer|Editor|Admin/ })
      .click()
    await this.page.locator('.options').getByText(level, { exact: true }).click()
    await expect(this.accessRow(label)).toContainText(level)
  }

  async addAccess(search: string, label: string) {
    const input = this.page.getByPlaceholder('Add people or access groups')
    await input.fill(search)
    await input.press('Enter')
    await expect(this.accessRow(label)).toContainText('Viewer')
  }

  async saveAccess() {
    const save = this.page.getByRole('button', { name: /Save access$/ })
    await save.click()
    await expect(save).toBeDisabled()
  }

  itemNameCells() {
    return this.itemsTable.locator('tbody td.name')
  }

  // FLAG: header names change on hover (their icon buttons appear), so headers are found by data-column-id
  itemColumnHeader(columnId: string) {
    return this.itemsTable.locator(`th[data-column-id="${columnId}"]`)
  }

  async itemColumnMenu(columnId: string, item: string) {
    const header = this.itemColumnHeader(columnId)
    await header.hover()
    await header.getByRole('button', { name: 'more_horiz', exact: true }).click()
    await menuItem(this.page, item).click()
  }

  // FLAG: the sort button is icon-only and only shows while the header is hovered
  async toggleItemSort(columnId: string) {
    const header = this.itemColumnHeader(columnId)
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

  itemRow(label: string) {
    return this.itemsTable
      .getByRole('row')
      .filter({ has: this.page.locator('td.name', { hasText: label }) })
  }

  itemCell(label: string, columnId: string) {
    return this.itemRow(label).locator(`td.${columnId}`)
  }

  /**
   * The cell found by its id (`cell-<row id>-<column id>`), read from the row's name cell. Use it for a
   * column right of the screen: the table then scrolls sideways and unmounts the name column that
   * `itemCell` finds the row by.
   */
  async stableItemCell(label: string, columnId: string) {
    const nameId = await this.itemRow(label).locator('td.name > [id^="cell-"]').getAttribute('id')
    const rowId = nameId!.slice('cell-'.length, -'-name'.length)
    const cell = this.page.locator(`td:has(> [id="cell-${rowId}-${columnId}"])`)
    // columns far off screen are not mounted: scroll the table sideways until the cell is
    const container = this.page.getByTestId('list-items-table').locator('.table-container')
    await expect(async () => {
      if ((await cell.count()) === 0) {
        await container.evaluate((el) => el.scrollBy({ left: el.clientWidth / 2 }))
      }
      await expect(cell).toHaveCount(1, { timeout: 500 })
    }).toPass({ timeout: 15_000 })
    return cell
  }

  async dragItem(label: string, ontoLabel: string) {
    const handle = this.itemRow(label).getByTitle('Drag to reorder')
    // the handle fades in (visibility transition); a press before that lands on the cell instead
    await this.itemNameCell(label).hover()
    await expect(handle).toBeVisible()
    await handle.hover()
    const from = await handle.boundingBox()
    const to = await this.itemRow(ontoLabel).boundingBox()
    if (!from || !to) throw new Error('item rows are not visible')
    const x = from.x + from.width / 2
    const y = from.y + from.height / 2
    const direction = to.y < from.y ? -1 : 1
    // dnd-kit only starts a drag after the pointer moved 5px, so nudge it before heading to the target
    await this.page.mouse.down()
    await this.page.mouse.move(x, y + 10 * direction, { steps: 5 })
    // while dragging, the row itself is hidden and a copy follows the pointer
    await expect(this.itemRow(label)).toBeHidden()
    await this.page.mouse.move(x, to.y + to.height / 2, { steps: 10 })
    // the target row makes room for the dragged one once the drop position is known
    await expect.poll(async () => (await this.itemRow(ontoLabel).boundingBox())?.y).not.toBe(to.y)
    await this.page.mouse.up()
  }

  async clickItemCell(label: string, columnId: string, { shift = false } = {}) {
    const cell = this.itemCell(label, columnId)
    // click the left edge: the chevron on the right of enum cells opens their dropdown straight away
    await cell.click({ position: { x: 4, y: 4 }, modifiers: shift ? ['Shift'] : [] })
    await expect(cell).toHaveClass(/selected/)
  }

  /** Select the cells of one item row from one column to another, as a click and a Shift+click */
  async selectItemRange(label: string, fromColumnId: string, toColumnId: string) {
    await this.clickItemCell(label, fromColumnId)
    await this.clickItemCell(label, toColumnId, { shift: true })
  }

  async pickForSelectedCells(value: string) {
    await this.page.keyboard.press('Enter')
    await this.page.locator(`.options [data-value="${value}"]`).first().click()
  }

  get removeItemsButton() {
    // FLAG: icon-only button ("remove")
    return this.page.getByRole('button', { name: 'remove', exact: true })
  }

  async editItemTextCell(cell: Locator, value: string) {
    await cell.dblclick()
    const input = cell.locator('input')
    await expect(input).toBeFocused()
    await input.fill(value)
    // Enter saves and starts editing the same column in the next row; Escape leaves that editor unchanged
    await input.press('Enter')
    await expect(input).toBeHidden()
    await this.page.keyboard.press('Escape')
    await expect(this.page.locator('td.editing')).toHaveCount(0)
  }

  /** Type into a number or text item cell and press Enter; leaves it to the caller to wait for the result */
  async typeInItemCell(cell: Locator, value: string) {
    await cell.dblclick()
    const input = cell.locator('input')
    await expect(input).toBeFocused()
    await input.fill(value)
    await input.press('Enter')
  }

  /** Power Pack 1.8.2: the "List values" switch, off by default, shows the items' values instead of the entities' */
  async showListValues() {
    const toggle = this.page.getByRole('button', { name: 'List values', exact: true })
    await toggle.click()
    await expect(toggle).toHaveClass(/selected/)
  }

  async showItemColumn(label: string, submenu?: string) {
    // FLAG: icon-only button, and the lists panel has a second "add" button
    await this.page.locator('[data-tooltip="Add column"]').click()
    if (submenu) await menuItem(this.page, submenu).hover()
    await menuItem(this.page, label).click()
    // items toggle without closing the menu; the first Escape closes the submenu, the second the menu
    if (submenu) await this.page.keyboard.press('Escape')
    await this.page.keyboard.press('Escape')
    await expect(menuItem(this.page, label)).toBeHidden()
  }

  async openListAttributes() {
    await this.page.getByRole('button', { name: 'settings Customize', exact: true }).click()
    await this.page.getByText('List attributes', { exact: true }).click()
  }

  async createListAttribute(title: string) {
    await this.openListAttributes()
    await this.page.getByRole('button', { name: 'add Add attribute', exact: true }).click()
    // the editor's header follows the title as it is typed, so find it by its submit button
    const create = this.page.getByRole('button', { name: /Create attribute$/i })
    const editor = this.page.locator('.dialog').filter({ has: create })
    await expect(editor).toBeVisible()
    await editor.getByRole('textbox', { name: 'Label', exact: true }).fill(title)
    await create.click()
    await expect(editor).toBeHidden()
  }

  /** with the list attributes settings still open */
  async renameListAttribute(title: string, newTitle: string) {
    await this.page.getByText(title, { exact: true }).last().click()
    const editor = dialog(this.page, title)
    const label = editor.getByRole('textbox', { name: 'Label', exact: true })
    await expect(label).toHaveValue(title)
    await label.fill(newTitle)
    await this.page.getByRole('button', { name: /Save attribute$/i }).click()
  }

  /** Customize > List attributes > the attribute's more menu > Delete, which asks first */
  async askDeleteListAttribute(title: string) {
    const item = this.page
      .locator('.setting-option, li, div')
      .filter({ has: this.page.getByText(title, { exact: true }) })
      .filter({ has: this.page.getByRole('button', { name: 'more_horiz', exact: true }) })
      .last()
    await item.hover()
    await item.getByRole('button', { name: 'more_horiz', exact: true }).click()
    await this.page
      .getByText(/Delete$/)
      .last()
      .click()
  }

  private async importDialog(header: string | RegExp) {
    const wizard = new ListImportDialog(this.page, header)
    await expect(wizard.root).toBeVisible()
    return wizard
  }

  /** Import / Export > Import in the selected list's toolbar: imports into that list */
  async openImportIntoList(label: string) {
    await this.page.getByTestId('table-import-export').click()
    await this.page.getByTestId('import-file').click()
    return this.importDialog(`Import list items into ${label}`)
  }

  /** "Create list from CSV" in the lists header menu */
  async openCreateListFromCsv() {
    await this.headerMenu('Create list from CSV')
    return this.importDialog(/^Import list items/)
  }

  /** "Create list from CSV" in a list folder's menu: the new list goes into that folder */
  async openCreateListFromCsvIn(folderLabel: string) {
    await this.rowMenu(folderLabel, 'Create list from CSV')
    return this.importDialog(`Import list items into ${folderLabel}`)
  }

  /** The Import button shown while no list is selected: creates a new list */
  async openImportWithoutList() {
    await this.page.getByTestId('import-file').click()
    return this.importDialog(/^Import list items/)
  }

  // FLAG: the label is a plain div not associated with its value, so the row is found by CSS
  listField(label: string) {
    return this.page
      .locator('.field-row')
      .filter({ has: this.page.locator('.field-label', { hasText: new RegExp(`^${label}$`) }) })
      .locator('.field-value')
  }
}

export const hasPowerpack = async (api: AyonApi) => {
  const { addons } = await api.get('/api/addons')
  return addons.some((a: any) => a.name === 'powerpack' && a.productionVersion)
}

/** The "Add to list" dialog opened from any entity context menu */
export const addToList = async (page: Page, listLabel: string) => {
  const addDialog = dialog(page, 'Add to list')
  await expect(addDialog).toBeVisible()
  await addDialog.getByRole('row').filter({ hasText: listLabel }).click()
  await addDialog.getByRole('button', { name: 'Add to list' }).click()
  await expect(addDialog).toBeHidden()
}
