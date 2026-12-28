import { request } from '@playwright/test'
import { signInAs } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { AccountPage } from '../pages/AccountPage'

/** A session of the user on a workstation: AYON's launcher sends its name with the sign in */
const signInFromLauncher = async (
  baseURL: string,
  user: { name: string; password: string },
  device: string,
) => {
  const client = await request.newContext({ baseURL, storageState: { cookies: [], origins: [] } })
  const response = await client.post('/api/auth/login', {
    data: { name: user.name, password: user.password },
    headers: { 'x-ayon-hostname': device, 'x-ayon-platform': 'linux', 'x-ayon-version': '1.0.0' },
  })
  const { token } = await response.json()
  return {
    status: async () => {
      const headers = { Authorization: `Bearer ${token}` }
      return (await client.get('/api/users/me', { headers })).status()
    },
    dispose: () => client.dispose(),
  }
}

test.describe('account sessions', () => {
  test('sort my sessions and invalidate another one', async ({ createUser, browser, baseURL }) => {
    const user = await createUser()
    const first = await signInFromLauncher(baseURL!, user, 'workstation-a')
    const second = await signInFromLauncher(baseURL!, user, 'workstation-b')
    const { context, page } = await signInAs(browser, user.name, user.password)
    try {
      const account = new AccountPage(page)
      await account.gotoSessions()

      const devices = account.sessions.getByRole('gridcell', { name: /^workstation-/ })
      await account.sortSessions('Device')
      await expect(account.sessionsHeader('Device')).toHaveAttribute('aria-sort', 'ascending')
      await expect(devices).toHaveText(['workstation-a', 'workstation-b'])
      await account.sortSessions('Device')
      await expect(account.sessionsHeader('Device')).toHaveAttribute('aria-sort', 'descending')
      await expect(devices).toHaveText(['workstation-b', 'workstation-a'])

      await account.session('workstation-a').getByRole('button', { name: 'Invalidate' }).click()

      await expect(account.session('workstation-a')).toBeHidden()
      await expect(account.session('workstation-b')).toBeVisible()
      await expect.poll(() => first.status()).toBe(401)
      expect(await second.status()).toBe(200)
    } finally {
      await context.close()
      await first.dispose()
      await second.dispose()
    }
  })

  test('the columns fit in a narrow window until one is resized', async ({ page }) => {
    // a little less than the columns need
    await page.setViewportSize({ width: 1250, height: 800 })
    const account = new AccountPage(page)
    await account.gotoSessions()
    const lastColumn = account.sessionsHeader('Invalidate')
    const widthOf = async (header: string) =>
      (await account.sessionsHeader(header).boundingBox())!.width
    await expect(lastColumn).toBeInViewport({ ratio: 1 })
    const before = await widthOf('Device')

    await account.widenSessionsColumn('Device', 200)

    await expect.poll(() => widthOf('Device')).toBeGreaterThan(before + 150)
    await expect(lastColumn).not.toBeInViewport({ ratio: 1 })
  })
})
