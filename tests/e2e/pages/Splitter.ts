import { expect, Locator, Page } from '@playwright/test'

/** Two panels side by side with a gutter between them: the panel that holds `content` and the next one */
export class Splitter {
  readonly first: Locator
  readonly gutter: Locator
  readonly second: Locator

  // FLAG: panels and gutters have no role or name, so they are found by the splitter's class names
  constructor(readonly page: Page, content: Locator) {
    this.first = page.locator('.splitter-panel').filter({ has: content }).last()
    this.gutter = this.first.locator('xpath=following-sibling::*[1]')
    this.second = this.first.locator('xpath=following-sibling::*[2]')
  }

  /** The widths of both panels, once they are laid out */
  async widths() {
    await expect(this.first).toBeVisible()
    await expect(this.second).toBeVisible()
    const [first, second] = [await this.first.boundingBox(), await this.second.boundingBox()]
    return { first: first!.width, second: second!.width }
  }

  /** The first panel's share of both panels, in percent */
  async share() {
    const { first, second } = await this.widths()
    return (first / (first + second)) * 100
  }

  /** Drags the gutter by `x` pixels, or to the left edge of the window */
  async drag(x: number | 'left edge') {
    const box = (await this.gutter.boundingBox())!
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    await this.page.mouse.move(from.x, from.y)
    await this.page.mouse.down()
    // small steps: a move past the minimum size is left out, and the panel stays at the last one
    await this.page.mouse.move(x === 'left edge' ? 0 : from.x + x, from.y, { steps: 60 })
    await this.page.mouse.up()
  }
}
