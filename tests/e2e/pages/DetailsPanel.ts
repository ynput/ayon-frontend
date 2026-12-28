import { expect, Locator, Page } from '@playwright/test'
import { confirmDialog, dialog, menuItem } from '@ynput/ayon-e2e'

/**
 * The entity details panel (header with status/assignees + activity feed).
 * Shared by overview, task progress, products, dashboard and inbox.
 */
export class DetailsPanel {
  readonly root: Locator

  constructor(readonly page: Page, root?: Locator) {
    this.root = root ?? page.locator('.details-panel').first()
  }

  async expectOpenFor(label: string) {
    await expect(this.root).toBeVisible()
    // tasks show the folder as the title and "Task - <label>" below it
    await expect(this.header).toContainText(label)
  }

  async close() {
    await this.root.getByRole('button', { name: 'close', exact: true }).first().click()
    await expect(this.root).toBeHidden()
  }

  get moreButton() {
    return this.root.getByRole('button', { name: 'More actions', exact: true })
  }

  /** Open the "more" (…) menu of the panel's tools; returns its items' labels, in order */
  async openMoreMenu() {
    await this.moreButton.click()
    const items = this.page.locator('#ayon-menu-content li.menu-item')
    await expect(items.first()).toBeVisible()
    return items.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')))
  }

  // ---------------------------------------------------------------------------
  // header
  // ---------------------------------------------------------------------------

  get header() {
    return this.root.getByRole('heading', { level: 2 }).locator('xpath=../..')
  }

  get statusSelect() {
    return this.root.locator('.status-select').first()
  }

  async setStatus(status: string) {
    await this.statusSelect.click()
    await this.page.locator(`.options [data-value="${status}"]`).first().click()
    await expect(this.statusSelect).toContainText(status)
  }

  // FLAG: the priority dropdown has no label or class, so it is the header dropdown that is not status/assignee
  get priorityDropdown() {
    return this.root.locator(
      '.details-panel-header > .dropdown:not(.status-select):not(.assignee-select)',
    )
  }

  async setPriority(value: string, label: string) {
    await this.priorityDropdown.click()
    await this.page.locator(`.options [data-value="${value}"]`).first().click()
    await expect(this.priorityDropdown).toContainText(label)
  }

  get assigneeSelect() {
    return this.root.locator('.assignee-select').first()
  }

  async toggleAssignees(...userNames: string[]) {
    await this.assigneeSelect.click()
    for (const name of userNames) {
      await this.page.locator(`.options [data-value="${name}"]`).first().click()
    }
    // click outside to close: Escape also reaches the overview table, which clears the selection and the panel
    await this.root.getByRole('heading', { level: 2 }).click()
    await expect(this.page.locator('.options')).toBeHidden()
  }

  // the tab buttons by their tab ids, whatever their labels and icons
  async openTab(tab: 'feed' | 'subtasks' | 'files' | 'details') {
    await this.root.getByTestId(`details-panel-tab-${tab}`).click()
  }

  subtask(label: string) {
    return this.root.getByRole('listitem').filter({ hasText: label })
  }

  /** the button with the dates of a subtask, that opens a calendar */
  subtaskDates(label: string) {
    return this.subtask(label).getByRole('button', { name: /^(Set dates|Dates: )/ })
  }

  async searchSubtasks(text: string) {
    await this.search(this.root, text)
  }

  /**
   * Show the search bar of the open tab (the feed's by default), with its filters: it is behind the
   * tab header's search button and stays open once opened
   */
  async openSearch(scope: Locator = this.root.locator('.feed')) {
    const toggle = scope.getByTestId('panel-tab-search-toggle')
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  }

  private async search(scope: Locator, text: string) {
    await this.openSearch(scope)
    await scope.getByRole('textbox', { name: 'Search and filter' }).click()
    await this.page.keyboard.type(text)
    // Cmd/Ctrl+Enter adds the text as a search even when a filter name contains it
    await this.page.keyboard.press('ControlOrMeta+Enter')
  }

  get description() {
    return this.root.locator('.description-editor').first()
  }

  async editDescription(text: string) {
    await this.description.click()
    const save = this.root.getByRole('button', { name: 'Save', exact: true })
    await expect(save).toBeVisible()
    const editor = this.description.locator('[contenteditable="true"]')
    await expect(editor).toBeFocused()
    await editor.press('ControlOrMeta+a')
    await editor.pressSequentially(text)
    await save.click()
    await expect(save).toBeHidden()
  }

  // FLAG: the attribute label is a plain div not associated with its value, so the row is found by CSS
  attribute(label: string) {
    return this.root
      .locator('.field-row')
      .filter({ has: this.page.locator('.field-label', { hasText: new RegExp(`^${label}$`) }) })
      .locator('.field-value')
  }

  /** Type a value into an attribute and press Enter, without waiting for the editor to close */
  async typeAttribute(label: string, value: string) {
    const field = this.attribute(label)
    await field.click()
    const input = field.locator('input')
    await expect(input).toBeFocused()
    await input.fill(value)
    await input.press('Enter')
    return input
  }

  async setAttribute(label: string, value: string) {
    const input = await this.typeAttribute(label, value)
    await expect(input).toBeHidden()
  }

  // ---------------------------------------------------------------------------
  // feed
  // ---------------------------------------------------------------------------

  /** the rich text editor of the comment box (Lexical contenteditable) */
  get commentEditor() {
    return this.root.locator('.comment-editor [contenteditable="true"]').first()
  }

  comment(text: string) {
    return this.root.locator('.comment').filter({ hasText: text })
  }

  async addComment(text: string) {
    // the comment box is collapsed until clicked
    await this.root.getByText(/^(Leave a comment|Comment, or type)/).click()
    await expect(this.commentEditor).toBeVisible()
    await this.commentEditor.pressSequentially(text)
    const submit = this.root.getByRole('button', { name: 'Comment', exact: true })
    await submit.click()
    await expect(this.comment(text)).toBeVisible()
    // the comment shows before the server has it, the box stays busy (and keeps its keys) until then
    await expect(submit).toBeEnabled()
  }

  /** Type a comment that mentions a user, picking them by full name from the @ suggestions */
  async addCommentMentioning(text: string, fullName: string) {
    await this.root.getByText(/^(Leave a comment|Comment, or type)/).click()
    await expect(this.commentEditor).toBeVisible()
    // type the first name and pick the user from the list
    await this.commentEditor.pressSequentially(`${text} @${fullName.split(' ')[0]}`)
    await this.root.getByText(fullName, { exact: true }).click()
    await this.root.getByRole('button', { name: 'Comment', exact: true }).click()
  }

  async editComment(text: string, newText: string) {
    // pin the comment by its id (= activity id), its text changes while editing
    const id = await this.comment(text).getAttribute('id')
    const comment = this.root.locator(`.comment[id="${id}"]`)
    await comment.hover()
    await comment.getByRole('button', { name: 'edit_square' }).click()
    const editor = comment.locator('[contenteditable="true"]')
    await expect(editor).toBeVisible()
    await editor.press('ControlOrMeta+a')
    await editor.pressSequentially(newText)
    await comment.getByRole('button', { name: 'Save' }).click()
    await expect(this.comment(newText)).toBeVisible()
  }

  /** Delete in the comment's menu, which asks first */
  async askDeleteComment(text: string) {
    const comment = this.comment(text)
    await comment.hover()
    await comment.getByRole('button', { name: 'more_horiz' }).click()
    await menuItem(this.page, 'Delete').click()
  }

  async deleteComment(text: string) {
    await this.askDeleteComment(text)
    await confirmDialog(this.page).getByRole('button', { name: 'Delete' }).click()
    await expect(this.comment(text)).toBeHidden()
  }

  /** Toggle a reaction from the reaction picker of a comment */
  async react(text: string, emoji: string) {
    const comment = this.comment(text)
    await comment.hover()
    await comment.locator('.add-reaction').click()
    await this.page.locator('.emoji', { hasText: emoji }).first().click()
  }

  reaction(text: string, emoji: string) {
    return this.comment(text)
      .locator('div')
      .filter({ has: this.page.locator('.emoji', { hasText: emoji }) })
      .last()
  }

  activity(text: string | RegExp) {
    return this.root.locator('.feed').getByRole('listitem').filter({ hasText: text })
  }

  checklistItem(commentText: string, item: string) {
    return this.comment(commentText)
      .getByRole('listitem')
      .filter({ hasText: item })
      .getByRole('checkbox')
  }

  // FLAG: the native checkbox and its `<label>` have no size, only the icon inside the label can be clicked
  async toggleChecklistItem(commentText: string, item: string) {
    await this.comment(commentText)
      .getByRole('listitem')
      .filter({ hasText: item })
      .locator('label .icon')
      .click()
  }

  // FLAG: the feed's quick filters are icon-only buttons named by their ligature, found by their tooltip.
  // They are in the search bar: `openSearch()` first
  get commentsFilter() {
    return this.root.locator('.feed .quick-action[data-tooltip="Comments"]')
  }

  get checklistsFilter() {
    return this.root.locator('.feed .quick-action[data-tooltip="Checklists"]')
  }

  // FLAG: the feed filter dropdown entries are plain list items ("<icon> <label>")
  async addFeedFilter(label: string) {
    const feed = this.root.locator('.feed')
    await this.openSearch(feed)
    await feed.getByRole('textbox', { name: 'Search and filter' }).click()
    // wait for the refetch, until then the feed shows the old entries (a cached filter set is not refetched)
    const reloaded = this.page.waitForResponse(
      (res) =>
        new URL(res.url()).pathname === '/graphql' &&
        (res.request().postData() ?? '').includes('query GetActivities('),
    )
    await feed
      .getByRole('listitem')
      .filter({ has: this.page.getByText(label, { exact: true }) })
      .click()
    await reloaded
  }

  // FLAG: filter chips have no role or name; the feed's chip is found by its tooltip ("Category: A, B")
  get categoryFilterChip() {
    return this.root.locator('.feed .search-filter-item[data-tooltip^="Category"]')
  }

  get reasonFilterChip() {
    return this.root.locator('.feed .search-filter-item[data-tooltip^="Reason"]')
  }

  /** Filter the feed by one or more categories ("No category" included); several match any of them */
  filterFeedByCategory(first: string, ...more: string[]) {
    return this.filterFeedByValues('Category', this.categoryFilterChip, first, ...more)
  }

  /** Filter the feed by how activities belong to its entity: Made here, Related or Mentioned */
  filterFeedByReason(first: string, ...more: string[]) {
    return this.filterFeedByValues('Reason', this.reasonFilterChip, first, ...more)
  }

  private async filterFeedByValues(
    filter: string,
    chip: Locator,
    first: string,
    ...more: string[]
  ) {
    const feed = this.root.locator('.feed')
    const option = (label: string) =>
      feed
        .getByRole('listitem')
        .filter({ has: this.page.getByText(label, { exact: true }) })
        .first()
    const reloaded = () =>
      this.page.waitForResponse(
        (res) =>
          new URL(res.url()).pathname === '/graphql' &&
          (res.request().postData() ?? '').includes('query GetActivities('),
      )

    await this.openSearch(feed)
    await feed.getByRole('textbox', { name: 'Search and filter' }).click()
    await option(filter).click()
    // the first value applies at once
    let done = reloaded()
    await option(first).click()
    await done
    if (!more.length) return
    // the chip reopens the values as a multi-select that applies on Confirm
    await chip.click()
    for (const value of more) await option(value).click()
    done = reloaded()
    await feed.getByRole('button', { name: 'Confirm' }).click()
    await done
  }

  /** Open the values of the feed's review session filter, returns the values' labels */
  async openReviewSessionFilter() {
    const feed = this.root.locator('.feed')
    await this.openSearch(feed)
    await feed.getByRole('textbox', { name: 'Search and filter' }).click()
    await feed.locator('li[id="in_review_session"]').click()
    const values = feed.getByRole('listitem').filter({ hasText: /^(Any|This|No) review session$/ })
    await expect(values.first()).toBeVisible()
    return values.allInnerTexts()
  }

  async filterFeedByReviewSession(value: string) {
    const feed = this.root.locator('.feed')
    const chip = feed.locator('.search-filter-item').filter({ hasText: 'review session' })
    if (await chip.count()) await chip.getByRole('button', { name: 'close', exact: true }).click()
    await this.openReviewSessionFilter()
    await feed.getByRole('listitem').filter({ hasText: value }).click()
    await expect(chip).toContainText(value)
  }

  async searchFeed(text: string) {
    const reloaded = this.page.waitForResponse(
      (res) =>
        new URL(res.url()).pathname === '/graphql' &&
        (res.request().postData() ?? '').includes('query GetActivities('),
    )
    await this.search(this.root.locator('.feed'), text)
    await reloaded
  }

  // FLAG: the new comment box has no role or name, so it is the `.comment-container` directly in the feed
  get newCommentBox() {
    return this.root.locator('.feed > .comment-container')
  }

  async openCommentBox() {
    await this.root.getByText(/^(Leave a comment|Comment, or type)/).click()
    await expect(this.commentEditor).toBeVisible()
  }

  async submitComment() {
    await this.newCommentBox.getByRole('button', { name: 'Comment', exact: true }).click()
  }

  // FLAG: the category picker is an unlabeled dropdown; its value is a tag reading the category or "Category"
  categoryPicker(scope: Locator = this.newCommentBox) {
    return scope.locator('.dropdown:has(.editing)').first()
  }

  /** Pick a category (or "No category") in the picker of the new comment box or of an edited comment */
  async pickCategory(category: string, scope: Locator = this.newCommentBox) {
    await this.categoryPicker(scope).click()
    // FLAG: picker options are plain `li` items; "No category" has no data-value of its own
    await this.page.locator('.options li').filter({ hasText: category }).first().click()
    await expect(this.page.locator('.options')).toBeHidden()
  }

  /** The categories the picker offers, without "No category" */
  async categoryOptions(scope: Locator = this.newCommentBox) {
    await this.categoryPicker(scope).click()
    const options = this.page.locator('.options li[data-value]')
    await expect(options.first()).toBeVisible()
    const labels = await options.allInnerTexts()
    await this.page.keyboard.press('Escape')
    await expect(this.page.locator('.options')).toBeHidden()
    // option text is "<icon ligature><label>"
    return labels.map((l) => l.replace(/^(crop_square|clear)/, '').trim())
  }

  async addCommentInCategory(text: string, category: string) {
    // the box stays open after posting
    if (!(await this.commentEditor.isVisible())) await this.openCommentBox()
    await this.pickCategory(category)
    await this.commentEditor.pressSequentially(text)
    await this.submitComment()
    await expect(this.comment(text)).toBeVisible()
  }

  async changeCommentCategory(text: string, category: string) {
    const id = await this.comment(text).getAttribute('id')
    const comment = this.root.locator(`.comment[id="${id}"]`)
    await comment.hover()
    await comment.getByRole('button', { name: 'edit_square' }).click()
    await this.pickCategory(category, comment)
    await comment.getByRole('button', { name: 'Save' }).click()
    await expect(comment.locator('[contenteditable="true"]')).toBeHidden()
  }

  // FLAG: the category flag is a span without a role, found by its tooltip ("Category: X" or "Category not found...")
  categoryFlag(commentText: string) {
    return this.comment(commentText).locator('[data-tooltip^="Category"]')
  }

  // FLAG: the attach button is icon-only, its accessible name is the icon ligature "attach_file"
  async attachFiles(...paths: string[]) {
    const chooser = this.page.waitForEvent('filechooser')
    await this.newCommentBox.getByRole('button', { name: 'attach_file', exact: true }).click()
    await (await chooser).setFiles(paths)
  }

  // FLAG: file cards have no role or name; a card is the element around the footer with the name
  fileCard(scope: Locator, fileName: string) {
    return scope.locator('div:has(> footer .name-wrapper)').filter({ hasText: fileName })
  }

  attachment(commentText: string, fileName: string) {
    return this.fileCard(this.comment(commentText), fileName)
  }

  // FLAG: the mention picker is a popover without a role or name, found by its `mention-menu` class
  get mentionPicker() {
    return this.page.locator('.mention-menu')
  }

  get mentionOptions() {
    return this.mentionPicker.getByRole('option')
  }

  /**
   * A picker option by its text. Options read "<icon> <context> - <label> [<age>] <type>",
   * e.g. "photo_library renderMain - v001 Just now Version" or "layers sh010 - comp Task"; project
   * search results show the folder's path as context ("sq020/sh030 - fxsim")
   */
  mentionOption(text: string) {
    const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return this.mentionPicker.getByRole('option', { name: new RegExp(`(^|[ /])${escaped}( |$)`) })
  }

  /**
   * The type each option shows on its right ("Task", "Folder", "Version", "User", ...), in order,
   * without the "Browse <type>s…" option
   */
  async mentionOptionTypes() {
    return (await this.mentionOptionNames())
      .filter((name) => !/Search project…$/.test(name))
      .map((name) => name.split(' ').pop())
  }

  /** The accessible names of the picker's options, in order */
  async mentionOptionNames() {
    if (!(await this.mentionOptions.count())) return []
    const snapshot = await this.mentionPicker
      .getByRole('listbox')
      .ariaSnapshot({ timeout: 2000 })
      .catch(() => '')
    return [...snapshot.matchAll(/- option "(.*?)"(?: \[selected\])?:?$/gm)].map((m) => m[1])
  }

  /** Type `@<search>` and pick the option with this text, e.g. "sh010 - comp" */
  async mention(search: string, option: string, editor?: Locator) {
    await (editor ?? this.commentEditor).pressSequentially(`@${search}`)
    await this.mentionOption(option).click()
  }

  // FLAG: mentions in an editor are spans without a role, found by their `mention` class
  editorMentions(editor: Locator = this.commentEditor) {
    return editor.locator('.mention')
  }

  /** Paste text into an editor through the clipboard (needs clipboard permissions) */
  async paste(text: string, editor: Locator = this.commentEditor) {
    await this.page.evaluate((t) => navigator.clipboard.writeText(t), text)
    await editor.press('ControlOrMeta+v')
  }

  /** The entity's link from "Share" > "Copy link" (needs clipboard permissions) */
  async copyLink() {
    await this.page.evaluate(() => navigator.clipboard.writeText(''))
    await this.moreButton.click()
    await menuItem(this.page, 'Share').click()
    const share = dialog(this.page, 'Share')
    await share.getByRole('button', { name: /^Copy link/ }).click()
    const clipboard = () => this.page.evaluate(() => navigator.clipboard.readText())
    await expect.poll(clipboard).not.toBe('')
    // the dialog closes once the link is copied
    await expect(share).toBeHidden()
    return clipboard()
  }

  // FLAG: references are spans without a role; they are found by their `reference` class
  reference(commentText: string, label: string) {
    return this.comment(commentText).locator('.reference').filter({ hasText: label })
  }

  // FLAG: the slide-out is a second `.details-panel` without a role, name or class of its own
  static slideOut(page: Page) {
    return new DetailsPanel(page, page.locator('.details-panel').nth(1))
  }

  // FLAG: the watchers button (bell) is icon-only without a name, so it is found by its tooltip
  get watchersButton() {
    return this.root.locator('button[data-tooltip="Watchers"]')
  }

  async setWatching(watch: boolean) {
    await this.watchersButton.click()
    // FLAG: both entries are plain divs without a role, found by their title
    await this.page.getByText(watch ? 'Watch' : 'Unwatch', { exact: true }).click()
    await expect(this.watchersButton).toHaveText(watch ? 'notifications_active' : 'notifications')
    await this.closeDropdown()
  }

  async toggleWatchers(...userNames: string[]) {
    await this.watchersButton.click()
    for (const name of userNames) {
      await this.page.locator(`.options [data-value="${name}"]`).first().click()
    }
    await this.closeDropdown()
  }

  private async closeDropdown() {
    // click outside to close: Escape also reaches the overview table, which clears the selection and the
    // panel. The left edge of the open tab's title: the header dropdowns open right-aligned, over the
    // summary, so they do not cover it
    await this.root
      .locator('.panel-tab-header .panel-header-label')
      .filter({ visible: true })
      .first()
      .click({ position: { x: 2, y: 2 } })
    await expect(this.page.locator('.options')).toBeHidden()
    await expect(this.page.locator('.options')).toBeHidden()
  }
}
