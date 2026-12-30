import { Page, test } from '@playwright/test'
import { AyonApi } from './api'

type AddonOptions = {
  /** also skip unless TEST_LICENSED_ADDONS lists the addon (e.g. powerpack) */
  license?: boolean
  /** skip when the production version is older, e.g. '1.3.0' */
  minVersion?: string
}

// the addons the test server has a license for, comma separated. The tests can't look it up: only the
// addons' own code checks a license.
const LICENSED_ADDONS = 'TEST_LICENSED_ADDONS'

const isLicensed = (name: string) =>
  (process.env[LICENSED_ADDONS] ?? '')
    .split(',')
    .map((addon) => addon.trim())
    .includes(name)

// addon name -> production version
type ProductionAddons = Record<string, string>

// one lookup per worker; bundles do not change during a run
let productionAddons: Promise<ProductionAddons> | undefined

const loadProductionAddons = async (api: AyonApi): Promise<ProductionAddons> => {
  const { addons } = await api.get('/api/addons')
  const production: ProductionAddons = {}
  for (const addon of addons)
    if (addon.productionVersion) production[addon.name] = addon.productionVersion
  return production
}

const isOlder = (version: string, min: string) => {
  const parse = (v: string) =>
    v
      .split(/[.-]/)
      .slice(0, 3)
      .map((n) => parseInt(n, 10) || 0)
  const [a, b] = [parse(version), parse(min)]
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i]
  return false
}

/** Why the addon can't be tested on this server, or undefined when it can */
export const addonUnavailable = async (
  api: AyonApi,
  name: string,
  options: AddonOptions = {},
): Promise<string | undefined> => {
  productionAddons ??= loadProductionAddons(api)
  const version = (await productionAddons)[name]
  if (!version) return `needs the ${name} addon in the production bundle`
  if (options.minVersion && isOlder(version, options.minVersion))
    return `needs ${name} ${options.minVersion} or newer (production has ${version})`
  if (options.license && !isLicensed(name))
    return `needs a ${name} license (list it in ${LICENSED_ADDONS} when the server has one)`
  return undefined
}

/**
 * Skips the current test (or every test, from `beforeEach`) unless the addon is in the production
 * bundle, and optionally licensed and recent enough. Returns the production version.
 */
export const requireAddon = async (api: AyonApi, name: string, options: AddonOptions = {}) => {
  const reason = await addonUnavailable(api, name, options)
  test.skip(!!reason, reason)
  return (await productionAddons!)[name]
}

/**
 * The page sees no Power Pack license, whatever the server's: the powerpack's `license` module is
 * left out of `/api/frontendModules`, so the page's license check falls back to "not licensed".
 * Call it before the page loads. Only for behaviour the page alone decides by the license.
 */
export const withoutPowerLicense = async (page: Page) => {
  await page.route('**/api/frontendModules*', async (route) => {
    const response = await route.fetch()
    const modules = await response.json()
    await route.fulfill({
      response,
      json: modules.map((m: any) => {
        if (m.addonName !== 'powerpack') return m
        const kept = { ...m.modules }
        delete kept.license
        return { ...m, modules: kept }
      }),
    })
  })
}

/**
 * The page sees an older Power Pack version than the server has. Its modules still load, from the
 * installed version. Call it before the page loads. `onServer`: the versions the page sees on the
 * server, by default only the one in the bundle.
 */
export const withPowerpackVersion = async (
  page: Page,
  version: string,
  onServer: string[] = [version],
) => {
  let installed = ''
  await page.route(
    (url) => url.pathname === '/api/addons',
    async (route) => {
      const response = await route.fetch()
      const data = await response.json()
      for (const addon of data.addons) {
        if (addon.name !== 'powerpack') continue
        const [details] = Object.values(addon.versions)
        addon.versions = Object.fromEntries(onServer.map((v) => [v, details]))
        addon.productionVersion = version
      }
      await route.fulfill({ response, json: data })
    },
  )
  await page.route('**/api/frontendModules*', async (route) => {
    const response = await route.fetch()
    const modules = await response.json()
    await route.fulfill({
      response,
      json: modules.map((m: any) => {
        if (m.addonName !== 'powerpack') return m
        installed = m.addonVersion
        return { ...m, addonVersion: version }
      }),
    })
  })
  await page.route(`**/addons/powerpack/${version}/frontend/modules/**`, async (route) => {
    const url = route
      .request()
      .url()
      .replace(`/addons/powerpack/${version}/`, `/addons/powerpack/${installed}/`)
    await route.fulfill({ response: await route.fetch({ url }) })
  })
}
