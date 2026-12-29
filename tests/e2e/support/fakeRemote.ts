import type { Page } from '@playwright/test'

const addedTo = new WeakMap<Page, object[]>()

const addModules = async (page: Page, addon: object) => {
  const added = addedTo.get(page)
  if (added) return void added.push(addon)
  const addons = [addon]
  addedTo.set(page, addons)
  await page.route('**/api/frontendModules*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: [...(await response.json()), ...addons] })
  })
}

/**
 * Adds a made up addon to the page, loaded like an installed one: listed in `/api/frontendModules`
 * with a `manifest`, its `remoteEntry.js` a module federation container. `contributes` is the
 * source of the manifest's list. It gets the packages AYON shares with addons as
 * `await shared('primereact/confirmdialog')`, the way an addon that shares them does. `app` is the
 * source of a component AYON renders on every page, the addon's `App` module.
 */
export const fakeRemote = async (page: Page, addon: string, contributes: string, app?: string) => {
  await addModules(page, {
    addonName: addon,
    addonVersion: '1.0.0',
    modules: { [addon]: app ? ['manifest', 'App'] : ['manifest'] },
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
        const app = { default: ${app} }
        export const get = async (name) => () => (name.endsWith('App') ? app : manifest)
      `,
    }),
  )
}
