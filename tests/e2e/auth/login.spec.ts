import { expect, test } from '../fixtures'
import { LoginPage } from '../pages/LoginPage'

// these tests sign in themselves, and signing out must never invalidate the shared admin session
test.use({ storageState: { cookies: [], origins: [] } })

test.describe('login', () => {
  test('a user can log in with their password and sign out again', async ({ page, createUser }) => {
    const user = await createUser({ fullName: 'Login Tester' })
    const login = new LoginPage(page)

    await login.goto()
    await login.login(user.name, user.password)

    await expect(page).toHaveURL(/\/dashboard\/tasks/)
    await expect(login.userMenuButton).toBeVisible()

    // the media cookie is SameSite=Lax, and Secure only over https (CDP shows if it was set)
    const cdp = await page.context().newCDPSession(page)
    const sessionCookie = async () =>
      (await cdp.send('Network.getCookies')).cookies.find((cookie) => cookie.name === 'accessToken')
    const cookie = await sessionCookie()
    expect(cookie?.value).toBeTruthy()
    expect(cookie?.sameSite).toBe('Lax')
    expect(cookie?.secure).toBe(new URL(page.url()).protocol === 'https:')
    // same-origin requests without the Authorization header still sign in with it
    const status = await page.evaluate(async () => (await fetch('/api/users/me')).status)
    expect(status).toBe(200)

    await login.signOut()
    await expect(page).toHaveURL(/\/login/)
    await expect(login.usernameInput).toBeVisible()
    expect(await sessionCookie()).toBeUndefined()

    // the session is really gone, not just hidden
    await page.goto('/dashboard/tasks')
    await expect(login.usernameInput).toBeVisible()
  })

  test('a wrong password shows an error and keeps the user on the login page', async ({
    page,
    createUser,
  }) => {
    const user = await createUser()
    const login = new LoginPage(page)

    await login.goto()
    await login.login(user.name, 'definitely-not-the-password')

    await expect(
      page.getByRole('alert').filter({ hasText: /invalid|incorrect|password/i }),
    ).toBeVisible()
    await expect(login.usernameInput).toBeVisible()
    await expect(login.userMenuButton).toBeHidden()
  })

  test('submitting an empty form asks for credentials', async ({ page }) => {
    const login = new LoginPage(page)
    await login.goto()
    await login.submitButton.click()
    await expect(
      page.getByRole('alert').filter({ hasText: 'Please enter username and password to login' }),
    ).toBeVisible()
  })

  test('a token link keeps showing the loading page until sign-in finishes', async ({ page }) => {
    const login = new LoginPage(page)
    let release!: () => void
    const released = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/api/auth/tokenauth*', async (route) => {
      await released
      await route.fulfill({ status: 400, json: { detail: 'Invalid or expired token' } })
    })

    const info = page.waitForResponse('**/api/info?full=true')
    const signIn = page.waitForRequest('**/api/auth/tokenauth*')
    try {
      await page.goto('/login/_token?q=synthetic')
      await (await info).finished()
      await signIn
      // Let the site info render while the token response is still pending.
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      )
      await expect(page.locator('[data-loading-page]')).toBeVisible()
      await expect(login.usernameInput).toBeHidden()
    } finally {
      release()
    }

    await expect(
      page.getByRole('alert').filter({ hasText: 'Invalid or expired token' }),
    ).toBeVisible()
    await expect(login.usernameInput).toBeVisible()
  })

  for (const isGuest of [false, true]) {
    const account = isGuest ? 'a guest' : 'a signed-in user'
    test(`a Review open link is ${
      isGuest ? 'discarded' : 'kept in the tab'
    } for ${account}`, async ({ page }) => {
      const path = '/projects/Test/reviews/synthetic'
      const token = 'review.Test.example'
      await page.route('**/api/info?full=true', (route) => route.fulfill({ json: {} }))
      await page.route('**/api/auth/tokenauth*', (route) =>
        route.fulfill({
          json: {
            user: { name: 'alex', data: { isGuest } },
            token: 'synthetic-session',
            redirectUrl: path,
          },
        }),
      )
      // Stop before the addon consumes the link.
      await page.route(`**${path}`, (route) =>
        route.fulfill({ contentType: 'text/html', body: '<html></html>' }),
      )

      await page.goto(`/login/_token?q=${token}`)
      await expect(page).toHaveURL(path)
      const link = await page.evaluate(() => sessionStorage.getItem('ayon-review-open-link'))
      if (isGuest) expect(link).toBeNull()
      else expect(JSON.parse(link ?? 'null')).toMatchObject({ path, user: 'alex', token })
    })
  }

  test('opening a deep link while signed out returns there after login', async ({
    page,
    api,
    projectName,
    createUser,
  }) => {
    const user = await createUser({ isAdmin: true })
    await api.createFolder(projectName, { name: 'deep_link_folder' })
    const login = new LoginPage(page)

    await page.goto(`/projects/${projectName}/overview`)
    await expect(login.usernameInput).toBeVisible()
    await login.login(user.name, user.password)

    await expect(page).toHaveURL(new RegExp(`/projects/${projectName}/overview`))
  })

  test('signed-out deep links keep their query parameters when SSO is enabled', async ({
    page,
  }) => {
    await page.route('**/api/info?full=true', (route) =>
      route.fulfill({
        json: {
          ssoOptions: [{ name: 'Example', url: '/example', redirectKey: 'redirect_uri' }],
        },
      }),
    )

    const path = '/projects/Test/reviews/synthetic?tab=details'
    await page.goto(path)
    await expect(page.getByRole('link', { name: /Login with Example/ })).toBeVisible()
    await expect(page).toHaveURL(path)
  })
})
