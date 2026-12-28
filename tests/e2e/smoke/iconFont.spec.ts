import { expect, test } from '../fixtures'

// The production build starts with a small icon font and loads ARC's full one after it
// (vite-plugins/iconFont.ts, src/lazy/loadIconFont.ts). The dev server has the full one only.
test('icons show from the small font, then every icon there is', async ({ page }) => {
  test.skip(!!process.env.TEST_DEV_SERVER, 'only the production build has the small font')
  const fonts: string[] = []
  page.on('request', (request) => {
    const [, name] = request.url().match(/\/(icons|material-symbols)[^/]*\.woff2$/) ?? []
    if (name) fonts.push(name)
  })
  await page.goto('/account')
  await expect(page.getByRole('button', { name: 'Admin', exact: true })).toBeVisible()

  const width = (icon: string) =>
    page.evaluate((name) => {
      const element = document.createElement('span')
      element.className = 'material-symbols-outlined'
      element.style.fontSize = '20px'
      element.textContent = name
      document.body.append(element)
      const { width } = element.getBoundingClientRect()
      element.remove()
      return width
    }, icon)

  expect(await width('admin_panel_settings')).toBe(20)
  // not named anywhere in the code, but it can be picked for a folder type
  await expect.poll(() => width('airline_seat_flat')).toBe(20)
  expect(fonts).toEqual(['icons', 'material-symbols'])
})
