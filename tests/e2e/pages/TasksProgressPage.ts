import { expect, Locator, Page } from '@playwright/test'

/**
 * Task progress: the Overview's built-in view (/projects/:project/overview?view=task-progress).
 * One row per folder, one column per task type, a card per task in its cell.
 */
export class TasksProgressPage {
  constructor(readonly page: Page) {}

  async goto(project: string) {
    await this.page.goto(`/projects/${project}/overview?view=task-progress`)
    await expect(this.page.getByRole('columnheader', { name: /Folder/ }).first()).toBeVisible({
      timeout: 30_000,
    })
  }

  /** Pick a folder in the hierarchy on the left; the table shows it and its descendants */
  async selectFolder(label: string) {
    await this.page.getByRole('table').first().getByText(label, { exact: true }).click()
  }

  /** a folder's row of the table (its rows have the task columns' cells) */
  folderRow(label: string): Locator {
    return this.page
      .locator('tr')
      .filter({ has: this.page.locator('.task-column-cell') })
      .filter({ has: this.page.getByText(label, { exact: true }) })
  }

  /** A task's card in its folder's row (cards carry the task label as tooltip) */
  taskCell(folderLabel: string, taskLabel: string): Locator {
    return this.folderRow(folderLabel).locator(`[data-task-id][data-tooltip="${taskLabel}"]`)
  }

  // FLAG: a selected card has no selected state of its own; once selected its pickers can be edited
  private async expectSelected(cell: Locator) {
    await expect(cell.locator('.tag.status.editable')).toBeVisible()
  }

  async setStatus(folderLabel: string, taskLabel: string, to: string) {
    const cell = this.taskCell(folderLabel, taskLabel)
    // the first click only selects the card, edits apply to selected cards
    await cell.click()
    await this.expectSelected(cell)
    await cell.locator('.tag.status.editable').click()
    await this.page.locator(`.options [data-value="${to}"]`).first().click()
    await expect(cell).toContainText(to)
  }

  async selectCells(...cells: [folderLabel: string, taskLabel: string][]) {
    for (const [i, [folderLabel, taskLabel]] of cells.entries()) {
      const cell = this.taskCell(folderLabel, taskLabel)
      await cell.click({ modifiers: i === 0 ? [] : ['ControlOrMeta'] })
      await this.expectSelected(cell)
    }
  }

  async setStatusOfSelected(folderLabel: string, taskLabel: string, to: string) {
    const cell = this.taskCell(folderLabel, taskLabel)
    await this.expectSelected(cell)
    await cell.locator('.tag.status.editable').click()
    await this.page.locator(`.options [data-value="${to}"]`).first().click()
  }

  // FLAG: avatars have no accessible name, they are found by their image url
  assigneeAvatar(folderLabel: string, taskLabel: string, userName: string): Locator {
    return this.taskCell(folderLabel, taskLabel).locator(
      `.tag.users img[src*="/users/${userName}/avatar"]`,
    )
  }

  async addAssignee(folderLabel: string, taskLabel: string, userName: string) {
    const cell = this.taskCell(folderLabel, taskLabel)
    await cell.click()
    await this.expectSelected(cell)
    // FLAG: the picker trigger is an unnamed tag on the card (assignee avatars or a placeholder)
    await cell.locator('.tag.users').click()
    await this.page.locator(`.options [data-value="${userName}"]`).click()
    await this.page.keyboard.press('Escape')
    await expect(this.page.locator(`.options [data-value="${userName}"]`)).toBeHidden()
  }
}
