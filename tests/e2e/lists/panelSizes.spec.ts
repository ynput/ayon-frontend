import { expect, test } from '../fixtures'
import { ListsPage } from '../pages/ListsPage'
import { Splitter } from '../pages/Splitter'

// a few pixels: the gutter and rounding
const TOLERANCE = 5

const expectClose = (value: number, expected: number, tolerance = TOLERANCE) =>
  expect(Math.abs(value - expected), `${value} is not close to ${expected}`).toBeLessThanOrEqual(
    tolerance,
  )

test.describe('resizable panels', () => {
  test('dragging the gutter resizes both panels, and a reload keeps the sizes', async ({
    page,
    projectName,
  }) => {
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    const splitter = new Splitter(page, lists.addListButton)
    const before = await splitter.widths()

    await splitter.drag(150)

    const after = await splitter.widths()
    expectClose(after.first, before.first + 150)
    expectClose(after.second, before.second - 150)

    await page.reload()
    await expect(lists.addListButton).toBeVisible({ timeout: 30_000 })
    const reloaded = await splitter.widths()
    expectClose(reloaded.first, after.first)
    expectClose(reloaded.second, after.second)
  })

  test('sizes saved by the previous splitter are used', async ({ page, projectName }) => {
    // what primereact's Splitter saved: the panel sizes in percent, under the same key
    await page.addInitScript(() =>
      localStorage.setItem('overview-splitter-table', JSON.stringify([30, 70])),
    )
    const lists = new ListsPage(page)
    await lists.goto(projectName)

    const splitter = new Splitter(page, lists.addListButton)
    await expect.poll(() => splitter.share()).toBeGreaterThan(29)
    expect(await splitter.share()).toBeLessThan(31)
  })

  test('a panel stops at its minimum size', async ({ page, projectName }) => {
    const lists = new ListsPage(page)
    await lists.goto(projectName)
    const splitter = new Splitter(page, lists.addListButton)

    await splitter.drag('left edge')

    // the panel of the lists keeps 2% of the page, so it can be dragged open again
    const share = await splitter.share()
    expect(share).toBeGreaterThanOrEqual(2)
    expect(share).toBeLessThan(4)

    await splitter.drag(200)
    expect((await splitter.widths()).first).toBeGreaterThan(200)
  })
})
