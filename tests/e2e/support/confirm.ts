import { expect, Page, Request } from '@playwright/test'
import { confirmDialog } from '@ynput/ayon-e2e'
import { test as base } from '../fixtures'

type Question = {
  header: string | RegExp
  /** what the user must be able to read, e.g. the names of what is deleted */
  message?: string | RegExp
  /** the labels of the two answers */
  cancel: string
  confirm: string
}

/** Checks the one open confirm dialog tells the user this, and returns it */
export const expectConfirm = async (page: Page, question: Question) => {
  const confirm = confirmDialog(page)
  await expect(confirm).toHaveCount(1)
  // the header's own text: its close icon is text too
  const header = confirm.locator('.header')
  const title = () => header.evaluate((element) => element.firstChild?.textContent?.trim() ?? '')
  if (typeof question.header === 'string') await expect.poll(title).toBe(question.header)
  else await expect.poll(title).toMatch(question.header)
  if (question.message) await expect(confirm).toContainText(question.message)
  for (const name of [question.cancel, question.confirm]) {
    await expect(confirm.getByRole('button', { name, exact: true })).toBeVisible()
  }
  return confirm
}

/** Answers the open confirm dialog with one of its buttons (`close` is the X), or with Escape */
export const answerConfirm = async (page: Page, answer: string) => {
  const confirm = confirmDialog(page)
  if (answer === 'Escape') {
    // the dialog has the focus once it is open
    await expect(confirm.locator(':focus')).toHaveCount(1)
    await page.keyboard.press('Escape')
  } else await confirm.getByRole('button', { name: answer, exact: true }).click()
  await expect(confirm).toHaveCount(0)
}

const isChange = (request: Request) =>
  !['GET', 'HEAD', 'OPTIONS'].includes(request.method()) &&
  new URL(request.url()).pathname.startsWith('/api/')

const describeRequest = (request: Request) =>
  `${request.method()} ${decodeURIComponent(new URL(request.url()).pathname)}`

/**
 * The requests that change data the page sends from now on, as `DELETE /api/secrets/name`. `about`
 * leaves out what the page saves by itself, e.g. the user's view.
 */
export const recordChanges = (page: Page, about: RegExp) => {
  const changes: string[] = []
  page.on('request', (request) => {
    if (isChange(request) && about.test(describeRequest(request))) {
      changes.push(describeRequest(request))
    }
  })
  return changes
}

type Answer = {
  status?: number
  json?: unknown
  /** the made up server does what was asked, so the page's next request sees it */
  apply?: (body: any, name: string) => void
}

/** The page's own server for requests that change data: none of them reaches the real one */
export class FakeServer {
  /** the changes the page asked for, in order, as `DELETE /api/secrets/name` */
  readonly changes: string[] = []
  /** changes a test did not expect: they fail it */
  readonly unexpected: string[] = []
  private answers: { method: string; path: RegExp; answer: Answer }[] = []

  constructor(readonly page: Page) {}

  async start() {
    // the page is in production, whatever the admin works in: in developer mode it follows a dev bundle
    await this.changeAnswer('/api/info', (info) => {
      if (info.user?.attrib) info.user.attrib.developerMode = false
      if (info.user?.data?.frontendPreferences)
        info.user.data.frontendPreferences.stagingMode = false
      return info
    })
    await this.page.route('**/api/**', async (route) => {
      const request = route.request()
      if (!isChange(request)) return route.fallback()
      const name = describeRequest(request)
      // what every page saves by itself or asks with POST; not data of the studio
      if (READS_AND_PREFERENCES.test(name)) return route.fulfill({ json: {} })
      const path = name.slice(request.method().length + 1)
      // the last one set wins, so a test can let the next request fail
      const found = this.answers.findLast((a) => a.method === request.method() && a.path.test(path))
      if (!found) {
        this.unexpected.push(name)
        return route.fulfill({ status: 500, json: { detail: `Not faked: ${name}` } })
      }
      this.changes.push(name)
      const { status = 200, json = {}, apply } = found.answer
      if (status < 400) apply?.(jsonBody(request), path.split('/').pop()!)
      return route.fulfill({ status, json })
    })
  }

  /** Answers `method` requests to `path` (`*` is one part of it), instead of the server. Returns how to undo it. */
  on(method: string, path: string, answer: Answer = {}) {
    const escaped = path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]+')
    const entry = { method, path: new RegExp(`^${escaped}$`), answer }
    this.answers.push(entry)
    return () => {
      this.answers = this.answers.filter((other) => other !== entry)
    }
  }

  /** Changes the server's answer to GET `path`, for the page only */
  async changeAnswer(path: string, change: (json: any) => any) {
    await this.page.route(
      (url) => url.pathname === path,
      async (route) => {
        if (route.request().method() !== 'GET') return route.fallback()
        const response = await route.fetch()
        await route.fulfill({ response, json: change(await response.json()) })
      },
    )
  }
}

const READS_AND_PREFERENCES =
  /^(POST \/api\/(actions\/|connect|bundles\/check$|query)|PATCH \/api\/users\/[^/]+\/frontendPreferences$)/

const jsonBody = (request: Request) => {
  try {
    return request.postDataJSON()
  } catch {
    return undefined
  }
}

/**
 * For actions on what the whole studio shares (services, bundles, addons, a server restart): with
 * `server` no change of the page reaches the real server, and one the test did not expect fails it.
 */
export const test = base.extend<{ server: FakeServer }>({
  server: [
    async ({ page }, use) => {
      const server = new FakeServer(page)
      await server.start()
      await use(server)
      expect(server.unexpected, 'changes the test did not fake').toEqual([])
    },
    { auto: false },
  ],
})

export { expect }
