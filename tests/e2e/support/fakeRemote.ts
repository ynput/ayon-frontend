import type { Page } from '@playwright/test'

/**
 * Adds a made up addon to the page, loaded like an installed one: listed in `/api/frontendModules`
 * with a `manifest`, its `remoteEntry.js` a module federation container. `contributes` is the
 * source of the manifest's list. It gets the packages AYON shares with addons as
 * `await shared('primereact/confirmdialog')`, the way an addon that shares them does.
 */
export const fakeRemote = async (page: Page, addon: string, contributes: string) => {
  await page.route('**/api/frontendModules*', async (route) => {
    const response = await route.fetch()
    const modules = await response.json()
    modules.push({ addonName: addon, addonVersion: '1.0.0', modules: { [addon]: ['manifest'] } })
    await route.fulfill({ response, json: modules })
  })
  await page.route(`**/addons/${addon}/1.0.0/**/remoteEntry.js*`, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
        let scope
        const shared = async (name) => {
          const [version] = Object.values(scope[name])
          return (await version.get())()
        }
        const manifest = { default: { contributes: ${contributes} } }
        export const init = (shareScope) => { scope = shareScope }
        export const get = async () => () => manifest
      `,
    }),
  )
}
