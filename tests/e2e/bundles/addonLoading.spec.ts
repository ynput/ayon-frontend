import type { Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { fakeRemote } from '../support/fakeRemote'

// What AYON loads next to each other when a page of an addon opens. Each test holds one download
// back: what doesn't need it has to go on.

/** Keeps the matching requests waiting. Returns a function that lets them go. */
const hold = async (page: Page, url: string | RegExp) => {
  let release = () => {}
  const released = new Promise<void>((resolve) => (release = resolve))
  await page.route(url, async (route) => {
    await released
    await route.fallback()
  })
  return release
}

/** A contribution with a page that shows `text`. `window.e2eAsked` tells that AYON wants its code. */
const addonPage = (slot: string, options: string, text: string) => `[{
  slot: '${slot}',
  id: 'e2e_page',
  title: 'E2E page',
  ${options}
  component: async () => {
    window.e2eAsked = true
    const { createElement } = await shared('react')
    return { default: () => createElement('p', null, '${text}') }
  },
}]`

const isAsked = (page: Page) => page.evaluate(() => !!(window as any).e2eAsked)

test('the list of addons loads next to the code of the page', async ({ page }) => {
  const release = await hold(page, /\/assets\/UserDashboardPage-[^/]+\.js/)
  const list = page.waitForRequest('**/api/frontendModules*')
  await page.goto('/dashboard/tasks')

  await list
  await expect(page.getByRole('button', { name: 'User menu' })).toBeVisible()
  release()
  await expect(page.getByRole('link', { name: 'Projects', exact: true })).toBeVisible()
})

test("a page of an addon doesn't wait for other addons", async ({ page, projectName }) => {
  await fakeRemote(page, 'e2e_ready', addonPage('studio.page', '', 'A studio page'))
  await fakeRemote(page, 'e2e_slow', '[]')
  const release = await hold(page, '**/addons/e2e_slow/**')

  await page.goto('/dashboard/e2e_page')
  await expect(page.getByText('A studio page')).toBeVisible()

  await fakeRemote(page, 'e2e_ready', addonPage('project.page', '', 'A project page'))
  await page.goto(`/projects/${projectName}/e2e_page`)
  await expect(page.getByText('A project page')).toBeVisible()
  release()
})

test('the code of a project page loads next to the project', async ({ page, projectName }) => {
  await fakeRemote(page, 'e2e_ready', addonPage('project.page', '', 'A project page'))
  const release = await hold(page, new RegExp(`/api/projects/${projectName}$`))
  await page.goto(`/projects/${projectName}/e2e_page`)

  await expect.poll(() => isAsked(page)).toBe(true)
  await expect(page.getByText('A project page')).toBeHidden()
  release()
  await expect(page.getByText('A project page')).toBeVisible()
})

for (const [slot, prefix] of [
  ['project.route', '/projects/'],
  ['studio.route', '/'],
] as const) {
  test(`the code of a ${slot} loads next to AYON's`, async ({ page, projectName }) => {
    await fakeRemote(page, 'e2e_ready', addonPage(slot, "path: 'e2e_route',", 'A full page'))
    const release = await hold(page, /\/assets\/AddonRoutes-[^/]+\.js/)
    await page.goto(`${prefix === '/' ? '' : prefix + projectName}/e2e_route`)

    await expect.poll(() => isAsked(page)).toBe(true)
    await expect(page.getByText('A full page')).toBeHidden()
    release()
    await expect(page.getByText('A full page')).toBeVisible()
  })
}

test('App modules of addons load after the page, not next to it', async ({ page }) => {
  const steps = () => page.evaluate(() => (window as any).e2eSteps ?? [])
  const step = (name: string) => `(window.e2eSteps ??= []).push('${name}')`
  await fakeRemote(page, 'e2e_ready', `(${step('manifest')}, [])`, `() => (${step('app')}, null)`)
  const release = await hold(page, /\/assets\/UserDashboardPage-[^/]+\.js/)
  await page.goto('/dashboard/tasks')

  await expect.poll(steps).toContain('manifest')
  // nothing tells that AYON doesn't ask for the module: give it the time it would need
  await page.waitForTimeout(500)
  expect(await steps()).not.toContain('app')
  release()
  await expect.poll(steps).toContain('app')
})

test("AYON's shared modules load next to its component library", async ({ page }) => {
  await fakeRemote(
    page,
    'e2e_ready',
    addonPage('studio.page', '', 'With a library').replace(
      "shared('react')",
      "shared('@ynput/ayon-react-components').then(() => shared('react'))",
    ),
  )
  // the installed addons ask for all of it
  const modules = [
    { addonName: 'e2e_ready', addonVersion: '1.0.0', modules: { e2e_ready: ['manifest'] } },
  ]
  await page.route('**/api/frontendModules*', (route) => route.fulfill({ json: modules }))
  const release = await hold(page, /\/assets\/arc-[^/]+\.js/)
  const sharedModules = page.waitForRequest(/\/assets\/hostSharedEntries-[^/]+\.js/)
  await page.goto('/dashboard/e2e_page')

  await sharedModules
  release()
  await expect(page.getByText('With a library')).toBeVisible()
})

test('the remote entry of an addon never comes from the cache', async ({ page }) => {
  await fakeRemote(page, 'e2e_ready', '[]')
  const entryOf = async (load: () => Promise<unknown>) => {
    const request = page.waitForRequest('**/addons/e2e_ready/**/remoteEntry.js*')
    await load()
    return (await request).url()
  }
  const first = await entryOf(() => page.goto('/dashboard/tasks'))
  const second = await entryOf(() => page.reload())

  expect(second).not.toBe(first)
})
