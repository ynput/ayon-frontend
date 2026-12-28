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
 * The Power Pack the signed-in user's page loads: the developer bundle's for a user in developer
 * mode, else the production one
 */
export const pagePowerPack = async (api: AyonApi) => {
  const me = await api.get('/api/users/me')
  const variant = me.attrib?.developerMode ? 'developer' : 'production'
  const modules: {
    addonName: string
    addonVersion: string
    modules: Record<string, string[]>
  }[] = await api.get('/api/frontendModules', { variant })
  const powerpack = modules.find((m) => m.addonName === 'powerpack')
  return { variant, version: powerpack?.addonVersion, modules: powerpack?.modules ?? {} }
}

/**
 * Why the signed-in user's page gets no Power Pack project search (mentions), or undefined when it
 * does: it needs a Power Pack license and the `mentionSearch` module of Power Pack's `powerpack` remote
 * in the bundle the page loads.
 */
export const powerSearchUnavailable = async (api: AyonApi): Promise<string | undefined> => {
  const reason = await addonUnavailable(api, 'powerpack', { license: true })
  if (reason) return reason
  const { variant, version, modules } = await pagePowerPack(api)
  if (!version) return `needs Power Pack in the ${variant} bundle`
  if (!modules.powerpack?.includes('mentionSearch'))
    return `needs a Power Pack with the mentionSearch module (the ${variant} bundle has ${version})`
  return undefined
}
