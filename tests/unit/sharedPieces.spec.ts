import { expect, test } from '@playwright/test'
import { addDays, addHours, subDays } from 'date-fns'
import { build } from 'esbuild'
import path from 'path'
import { getDueDate } from '../../shared/src/util/dueDate'
import { getInboxBody, getInboxDate, getInboxType } from '../../shared/src/util/inboxMessage'

// pieces of AYON that apps outside of it use too, from the shared package

test('a due date reads as a day near today, and tells when it has passed', () => {
  const at = (date: Date) => getDueDate(date.toISOString())
  const noon = new Date()
  noon.setHours(12, 0, 0, 0)
  expect(at(noon).label).toBe('Today')
  expect(at(addDays(noon, 1))).toEqual({ label: 'Tomorrow', isLate: false })
  expect(at(addDays(new Date(), 5))).toEqual({ label: 'in 5 days', isLate: false })
  expect(at(subDays(new Date(), 5))).toEqual({ label: '5 days ago', isLate: true })
  // without the "about" of date-fns
  expect(at(addDays(new Date(), 35)).label).toBe('in 1 month')
  for (const none of [undefined, null, '', 'not a date'])
    expect(getDueDate(none)).toEqual({ label: '', isLate: false })
})

test('an inbox row gets its icon, label and colour from its messages', () => {
  const review = (feedback?: string) => [{ activityData: { feedback } }]
  expect(getInboxType('comment', [{}])).toEqual({
    icon: 'chat',
    label: 'Comment',
    color: 'inherit',
  })
  expect(getInboxType('comment', [{}, {}], true)).toMatchObject({
    icon: 'forum',
    label: 'Comments',
  })
  expect(getInboxType('version.review', review('approve'))).toEqual({
    icon: 'task_alt',
    label: 'Approved',
    color: 'var(--md-sys-color-tertiary)',
  })
  expect(getInboxType('version.review', review('request_changes')).label).toBe('Changes requested')
  expect(getInboxType('version.review', review()).label).toBe('Review')
  expect(getInboxType('comment', [])).toEqual({ icon: 'notifications', color: 'inherit' })
})

test('an inbox row shows its first unread message without markdown, and a date', () => {
  const author = { name: 'demo', attrib: { fullName: 'Demo Artist' } }
  const comment = (body: string, isRead = false) => ({
    author,
    body,
    isRead,
    activityType: 'comment',
  })
  expect(getInboxBody([comment('Old', true), comment('**New** one'), comment('Next')])).toBe(
    'Demo Artist: New one',
  )
  expect(getInboxBody([comment('x'.repeat(80))])).toBe(`Demo Artist: ${'x'.repeat(75)}...`)
  expect(getInboxBody([comment('Old', true)])).toBe('')

  expect(getInboxDate('2024-03-05T14:30:00')).toBe('5 Mar 2024, 14:30')
  expect(getInboxDate('2024-03-05T14:30:00', { timeOnly: true })).toBe('14:30')
  expect(getInboxDate(new Date().toISOString())).toBe('Just now')
  expect(getInboxDate(addHours(new Date(), NaN).toString())).toBe('')
  expect(getInboxDate()).toBe('')
})

test.describe('in a page', () => {
  test.beforeEach(async ({ page }) => {
    const root = path.join(__dirname, '../..')
    const result = await build({
      entryPoints: [path.join(__dirname, 'fixtures/shared-pieces/entry.tsx')],
      bundle: true,
      write: false,
      format: 'iife',
      jsx: 'automatic',
      alias: { '@shared': path.join(root, 'shared/src') },
      loader: { '.svg': 'dataurl', '.woff2': 'empty' },
      outdir: 'out',
      define: { 'process.env.NODE_ENV': '"production"' },
      logLevel: 'silent',
    })
    const script = result.outputFiles.find((file) => file.path.endsWith('.js'))!
    await page.setContent('<div id="root"></div>')
    await page.addScriptTag({ content: script.text })
  })

  test('a tooltip shows above its element, or under it at the top of the window', async ({
    page,
  }) => {
    const tooltip = page.locator('.tooltip')
    const placeOf = async (button: string, text: string) => {
      const target = page.getByRole('button', { name: button })
      await target.hover()
      await expect(tooltip).toHaveText(text)
      await expect(tooltip).toHaveCSS('visibility', 'visible')
      return [(await target.boundingBox())!, (await tooltip.boundingBox())!]
    }
    const [middle, above] = await placeOf('In the middle', 'Middle')
    expect(above.y + above.height).toBeLessThanOrEqual(middle.y + 1)
    const [top, under] = await placeOf('At the top', 'Top')
    expect(under.y).toBeGreaterThanOrEqual(top.y + top.height)
  })

  test('a key closes the tooltip until the pointer leaves the element', async ({ page }) => {
    const tooltip = page.locator('.tooltip')
    const button = page.getByRole('button', { name: 'In the middle' })
    await button.hover()
    await expect(tooltip).toBeVisible()
    await page.keyboard.press('a')
    await expect(tooltip).toBeHidden()
    await button.dispatchEvent('mouseover')
    await expect(tooltip).toBeHidden()

    await page.mouse.move(600, 500)
    await button.hover()
    await expect(tooltip).toBeVisible()
  })

  test('Escape clears the search first, then reaches what is around it', async ({ page }) => {
    const field = page.getByRole('textbox', { name: 'Find people' })
    await expect(field).toBeFocused()
    await field.fill('anna')
    await field.press('Escape')
    await expect(field).toHaveValue('')
    await expect(page.locator('body')).not.toHaveClass(/closed/)
    await field.press('Escape')
    await expect(page.locator('body')).toHaveClass(/closed/)
  })
})
