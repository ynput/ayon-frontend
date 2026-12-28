import { expect, Page } from '@playwright/test'
import { confirmDialog, dialog, menuItem, toast } from '@ynput/ayon-e2e'
import { SettingsEditor } from './SettingsEditor'

export class AnatomyPresetsPage {
  readonly editor: SettingsEditor

  constructor(readonly page: Page) {
    this.editor = new SettingsEditor(page)
  }

  async goto() {
    await this.page.goto('/settings/anatomyPresets')
    await expect(this.row('AYON default (read only)')).toBeVisible({ timeout: 30_000 })
    await expect(this.editor.sectionHeader('Folder types')).toBeVisible()
  }

  // the row name of the primary preset ends with its "Primary" badge
  row(name: string) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return this.page
      .getByRole('grid', { name: 'Anatomy presets' })
      .getByRole('row', { name: new RegExp(`^${escaped}( Primary)?$`) })
  }

  async select(name: string) {
    await this.row(name).click()
    await expect(this.row(name)).toHaveAttribute('aria-selected', 'true')
  }

  /** Types in the search of the list, which the search button in its header opens */
  async search(text: string) {
    const header = this.page.locator('.table-list-header')
    const field = header.getByPlaceholder('Search')
    if (!(await field.isVisible())) await header.locator('[data-pin-id="search"]').click()
    await field.fill(text)
  }

  get setAsPrimaryButton() {
    return this.page.getByRole('button', { name: 'Set as primary' })
  }

  async saveAsNewPreset(name: string) {
    await this.page.getByRole('button', { name: 'Save as a new preset' }).click()
    const nameDialog = dialog(this.page, 'Create New Preset')
    await expect(nameDialog).toBeVisible()
    await nameDialog.getByPlaceholder('Preset name').fill(name)
    await nameDialog.getByRole('button', { name: 'Save' }).click()
    await expect(toast(this.page, `Preset ${name} saved`)).toBeVisible()
    await expect(nameDialog).toBeHidden()
  }

  async openRenameDialog(name: string) {
    await this.row(name).click({ button: 'right' })
    await menuItem(this.page, 'Rename').click()
    const nameDialog = dialog(this.page, 'Rename Preset')
    await expect(nameDialog).toBeVisible()
    return nameDialog
  }

  async renamePreset(name: string, newName: string) {
    const nameDialog = await this.openRenameDialog(name)
    await nameDialog.getByPlaceholder('New preset name').fill(newName)
    await nameDialog.getByRole('button', { name: 'Save' }).click()
    await expect(toast(this.page, `Preset renamed to ${newName}`)).toBeVisible()
    await expect(nameDialog).toBeHidden()
  }

  /** Delete in the preset's menu, which asks first */
  async askDeletePreset(name: string) {
    await this.row(name).click({ button: 'right' })
    await menuItem(this.page, 'Delete').click()
  }

  async deletePreset(name: string) {
    await this.askDeletePreset(name)
    const confirm = confirmDialog(this.page)
    await expect(confirm).toContainText(`Preset: ${name}`)
    await confirm.getByRole('button', { name: 'Delete' }).click()
    await expect(toast(this.page, `Preset: ${name} deleted`)).toBeVisible()
  }
}
