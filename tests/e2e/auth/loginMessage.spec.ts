import { expect, test } from '../fixtures'

// the login page is only shown signed out
test.use({ storageState: { cookies: [], origins: [] } })

test.describe('login page message', () => {
  test('a link inside a sentence stays on the same line as the text around it', async ({
    page,
  }) => {
    // set the message on the server's info response only, so the studio setting is never touched
    await page.route('**/api/info*', async (route) => {
      const response = await route.fetch()
      const info = await response.json()
      await route.fulfill({
        response,
        json: { ...info, motd: 'Read [the guide](https://example.com/guide) first.' },
      })
    })

    await page.goto('/login')

    const link = page.getByRole('link', { name: 'the guide' })
    await expect(link).toBeVisible()

    // the top of each piece of the sentence: the text before the link, the link, the text after it
    const tops = await link.evaluate((a) => {
      const top = (node: Node) => {
        const range = document.createRange()
        range.selectNodeContents(node)
        return Math.round(range.getBoundingClientRect().top)
      }
      return [top(a.previousSibling!), top(a), top(a.nextSibling!)]
    })

    expect(tops[1]).toBe(tops[0])
    expect(tops[2]).toBe(tops[0])
  })
})
