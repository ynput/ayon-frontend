import { expect, Locator, Page } from '@playwright/test'
import { DetailsPanel } from './DetailsPanel'

// FLAG: the viewer `Dialog` (@ynput/ayon-react-components) has no role="dialog" or name; found by id
export class ViewerPage {
  readonly root: Locator
  readonly details: DetailsPanel

  constructor(readonly page: Page) {
    this.root = page.locator('#viewer-dialog')
    this.details = new DetailsPanel(page, this.root.locator('.viewer-details-panel .details-panel'))
  }

  // FLAG: the clickable thumbnail is a div without a role, and the play icon over it blocks the img
  static async openFromThumbnail(panel: DetailsPanel, entityId: string) {
    await panel.root
      .locator('.thumbnail.clickable')
      .filter({ has: panel.page.getByRole('img', { name: `Entity thumbnail ${entityId}` }) })
      .click()
  }

  async expectOpen() {
    await expect(this.root).toBeVisible()
    await expect(this.versionDropdown).toBeVisible()
  }

  async close() {
    await this.root.getByRole('button', { name: 'close', exact: true }).first().click()
    await expect(this.root).toBeHidden()
  }

  // FLAG: the header dropdowns have no accessible name, only a tooltip
  get versionDropdown() {
    return this.root.locator('[data-tooltip="Version"]')
  }

  get productDropdown() {
    return this.root.locator('[data-tooltip="Product"]')
  }

  async expectVersion(name: string) {
    await expect(this.versionDropdown).toContainText(name)
    await expect(this.details.root.getByRole('heading', { level: 3 })).toHaveText(name)
  }

  // FLAG: the dropdown list (@ynput/ayon-react-components) is a plain `ul.options` without a listbox role
  async selectVersion(name: string) {
    await this.versionDropdown.click()
    await this.page.locator('.options').getByText(name, { exact: true }).click()
    await this.expectVersion(name)
  }

  // FLAG: the strip cards are divs without role or name (the label is only a tooltip); found by id
  reviewableCard(fileId: string) {
    return this.root.locator(`[id="preview-${fileId}"]`)
  }

  get reviewableCards() {
    return this.root.locator('.reviewable-card')
  }

  // FLAG: the native file input is laid over the upload area without a label, so it is found by CSS
  get uploadInput() {
    return this.root.locator('#upload input[type="file"]').first()
  }

  /** The canvas the player draws the current video frame or image on */
  get canvas() {
    return this.root.getByTestId('clip-canvas')
  }

  /**
   * The player shows this file: the header has its thumbnail, and the canvas has its size and a
   * drawn frame.
   */
  async expectShown(fileId: string, size: { width: number; height: number }) {
    await expect(this.root.locator(`img[src$="/files/${fileId}/thumbnail"]`).first()).toBeVisible()
    await expect
      .poll(() =>
        this.canvas.evaluate((canvas: HTMLCanvasElement) => {
          const { width, height } = canvas
          const pixel = canvas.getContext('2d')?.getImageData(width / 2, height / 2, 1, 1).data
          return { width, height, drawn: !!pixel?.[3] }
        }),
      )
      .toEqual({ width: size.width, height: size.height, drawn: true })
  }

  get playButton() {
    return this.root.getByTestId('playback-play')
  }

  async expectPlaying(playing: boolean) {
    await expect(this.playButton).toHaveAttribute('data-tooltip', playing ? 'Pause' : 'Play')
  }

  get frameInput() {
    return this.root.getByTestId('frame-control-input')
  }

  get totalFrames() {
    return this.root.getByTestId('frame-control-full')
  }

  /** Waits for the autoplay to start, then pauses */
  async pause() {
    await this.expectPlaying(true)
    await expect.poll(() => this.currentFrame()).toBeGreaterThan(1)
    await this.playButton.click()
    await this.expectPlaying(false)
  }

  async currentFrame() {
    return Number(await this.frameInput.inputValue())
  }

  get theaterButton() {
    return this.root.getByRole('button', { name: 'Theater' })
  }

  get frameLinkButton() {
    return this.details.root.getByRole('button', { name: 'Add frame link', exact: true })
  }

  async commentOnCurrentFrame(text: string) {
    const frame = await this.frameInput.inputValue()
    await this.details.root.getByText(/^(Leave a comment|Comment, or type)/).click()
    await expect(this.details.commentEditor).toBeVisible()
    await this.details.commentEditor.pressSequentially(text)
    await this.frameLinkButton.click()
    await expect(
      this.details.root.getByRole('button', { name: `Edit linked frame ${frame}`, exact: true }),
    ).toBeVisible()
    await this.details.root.getByRole('button', { name: 'Comment', exact: true }).click()
    await expect(this.details.comment(text)).toBeVisible()
  }

  frameLinkChip(commentText: string) {
    return this.details.comment(commentText).getByTestId('comment-frame-link-chip')
  }

  async goToFrame(frame: number) {
    await this.frameInput.fill(String(frame))
    await this.frameInput.press('Enter')
    await this.expectFrame(frame)
    // the player's shortcuts don't run from an input
    await this.frameInput.blur()
  }

  /** The player is on this frame: the field is disabled until it has decoded it */
  async expectFrame(frame: number) {
    await expect(this.frameInput).toHaveValue(String(frame))
    await expect(this.frameInput).toBeEnabled()
  }
}
