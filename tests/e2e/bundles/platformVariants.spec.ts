import type { Page } from '@playwright/test'
import { dialog, toast } from '@ynput/ayon-e2e'
import { expect, FakeServer, test } from '../support/confirm'

// Launchers and dependency packages built for a Linux distribution or a CPU architecture. They
// belong to the whole studio, so the page sees made up ones and `server` answers every change.

const LAUNCHER = '2.0.0'
const BUNDLE = 'e2e-variants'

type Build = { platform: string; distroShort?: string; arch?: string }

const WINDOWS: Build = { platform: 'windows', arch: 'x86_64' }
const MAC_ARM: Build = { platform: 'darwin', arch: 'arm64' }
const MAC_INTEL: Build = { platform: 'darwin', arch: 'x86_64' }
const LINUX: Build = { platform: 'linux' }
const ROCKY: Build = { platform: 'linux', distroShort: 'rocky9', arch: 'x86_64' }
const UBUNTU: Build = { platform: 'linux', distroShort: 'ubuntu22', arch: 'x86_64' }

const tag = ({ platform, distroShort, arch }: Build) =>
  [platform, distroShort, arch].filter(Boolean).join('-')
const installer = (build: Build) => `launcher-${tag(build)}.zip`
const pkg = (build: Build) => `package-${tag(build)}.zip`

const file = (filename: string, build: Build) => ({
  filename,
  ...build,
  platformTag: tag(build),
  size: 1000,
  sources: [{ type: 'server' }],
})

const fakeStudio = async (page: Page, server: FakeServer, launchers: Build[]) => {
  const packages = [WINDOWS, MAC_ARM, MAC_INTEL, LINUX, ROCKY, UBUNTU]
  const bundles: Record<string, unknown>[] = [
    {
      name: BUNDLE,
      createdAt: '2026-01-01T00:00:00Z',
      addons: {},
      isProduction: true,
      installerVersion: LAUNCHER,
      dependencyPackages: {
        [tag(WINDOWS)]: pkg(WINDOWS),
        // an Intel package, which the Apple Silicon launcher can't use
        darwin: pkg(MAC_INTEL),
        linux: pkg(LINUX),
        [tag(ROCKY)]: pkg(ROCKY),
      },
    },
  ]
  const answers: Record<string, () => unknown> = {
    '/api/addons': () => ({ addons: [] }),
    '/api/bundles': () => ({ bundles, productionBundle: BUNDLE, devBundles: [] }),
    '/api/desktop/installers': () => ({
      installers: launchers.map((build) => ({
        ...file(installer(build), build),
        version: LAUNCHER,
      })),
    }),
    '/api/desktop/dependencyPackages': () => ({
      packages: packages.map((build) => ({
        ...file(pkg(build), build),
        installerVersion: LAUNCHER,
      })),
    }),
  }
  await page.route(
    (url) => url.pathname in answers,
    (route) => {
      if (route.request().method() !== 'GET') return route.fallback()
      return route.fulfill({ json: answers[new URL(route.request().url()).pathname]() })
    },
  )
  await page.route('**/api/desktop/installers/*', (route) =>
    route.fulfill({ contentType: 'application/zip', body: 'not a real launcher' }),
  )
  server.on('PATCH', `/api/bundles/${BUNDLE}`, {
    apply: (body) => Object.assign(bundles[0], body),
  })
  server.on('POST', '/api/bundles', {
    apply: (body) => bundles.push({ ...body, createdAt: '2026-01-02T00:00:00Z' }),
  })
  return bundles
}

const platformLine = (page: Page, platform: string) =>
  page.getByRole('button', { name: new RegExp(`${platform}.*package`), expanded: false })

/** The line of a launcher variant, found by the button that sets its package */
const variantRow = (page: Page, label: string) =>
  page
    .getByRole('button', { name: new RegExp(`^(Add|Edit) dependency package: ${label}$`) })
    .locator('..')

const pickPackage = async (page: Page, filename: string) => {
  const picker = dialog(page, 'Update dependency package')
  await picker.locator('.dropdown').click()
  await page.locator(`.options [data-value="${filename}"]`).click()
  await picker.getByRole('button', { name: /Update Bundle Package$/ }).click()
  await expect(picker).toBeHidden()
}

test.describe('dependency packages of launcher variants', () => {
  let bundles: Record<string, unknown>[]
  test.beforeEach(async ({ page, server }) => {
    bundles = await fakeStudio(page, server, [WINDOWS, MAC_ARM, ROCKY, UBUNTU])
  })

  test('a bundle lists them by platform, with the package each variant gets', async ({ page }) => {
    await page.goto(`/settings/bundles?bundle=${BUNDLE}`)

    // one line for each platform until it is opened
    await expect(variantRow(page, 'Windows')).toContainText(pkg(WINDOWS))
    await expect(platformLine(page, 'macOS')).toContainText('No packages')
    await expect(platformLine(page, 'Linux')).toContainText('2 packages')
    await expect(variantRow(page, 'Rocky Linux 9')).toBeHidden()

    await platformLine(page, 'Linux').click()
    await expect(variantRow(page, 'Rocky Linux 9')).toContainText(pkg(ROCKY))
    // without its own package it gets the generic one
    await expect(variantRow(page, 'Ubuntu 22')).toContainText('Generic Linux')
    await expect(variantRow(page, 'Generic Linux')).toContainText(pkg(LINUX))

    await variantRow(page, 'Rocky Linux 9').getByText(pkg(ROCKY)).hover()
    await expect(page.getByText(`Installer: ${installer(ROCKY)}`)).toBeVisible()

    // a package of another architecture is not used, and the row says so
    await platformLine(page, 'macOS').click()
    const appleSilicon = variantRow(page, 'Apple Silicon')
    await expect(appleSilicon).toContainText('No package')
    await appleSilicon.getByText('warning', { exact: true }).hover()
    await expect(page.getByText(/is skipped, it is built for macOS – Intel/)).toBeVisible()
  })

  test('set the package of one variant, then remove it', async ({ page, server }) => {
    await page.goto(`/settings/bundles?bundle=${BUNDLE}`)
    const before = { ...(bundles[0].dependencyPackages as object) }
    await platformLine(page, 'Linux').click()
    const ubuntu = variantRow(page, 'Ubuntu 22')

    await ubuntu.getByRole('button', { name: /^Add/ }).click()
    // only packages that run on this variant are offered
    const picker = dialog(page, 'Update dependency package')
    await picker.locator('.dropdown').click()
    const options = page.locator('.options [data-value]')
    await expect(options).toHaveCount(2)
    await expect(options.filter({ hasText: pkg(LINUX) })).toBeVisible()
    await options.filter({ hasText: pkg(UBUNTU) }).click()
    await picker.getByRole('button', { name: /Update Bundle Package$/ }).click()

    await expect(toast(page, 'Bundle Dependency Package updated')).toBeVisible()
    await expect(picker).toBeHidden()
    await expect(ubuntu).toContainText(pkg(UBUNTU))
    // the packages of the other variants are kept
    expect(bundles[0].dependencyPackages).toEqual({ ...before, [tag(UBUNTU)]: pkg(UBUNTU) })

    await ubuntu.getByRole('button', { name: /^Edit/ }).click()
    await picker.getByRole('button', { name: /Remove package$/ }).click()
    await expect(picker).toBeHidden()
    await expect(ubuntu).toContainText('Generic Linux')
    expect(bundles[0].dependencyPackages).toEqual(before)
    expect(server.changes).toEqual(Array(2).fill(`PATCH /api/bundles/${BUNDLE}`))
  })

  test('a new bundle is saved with the package of a variant', async ({ page }) => {
    await page.goto('/settings/bundles')
    await page.getByRole('button', { name: /Add bundle/ }).click()
    await page.getByLabel('Bundle name').fill('e2e-new')
    // FLAG: the bundle form's labels are not associated with their fields
    const launcher = page
      .locator('div:has(> .field)')
      .filter({ has: page.getByText('Launcher version', { exact: true }) })
      .locator('.dropdown')
    await launcher.click()
    await page.getByTestId(`installer-option-${LAUNCHER}`).click()
    // the closed field shows the version and its platforms
    await expect(launcher).toContainText(LAUNCHER)
    await expect(launcher).toContainText('linux (2)')

    await platformLine(page, 'Linux').click()
    await variantRow(page, 'Rocky Linux 9').getByRole('button', { name: /^Add/ }).click()
    await pickPackage(page, pkg(ROCKY))
    await expect(variantRow(page, 'Rocky Linux 9')).toContainText(pkg(ROCKY))
    await page.getByRole('button', { name: /Create new bundle/ }).click()

    await expect(toast(page, 'Bundle created')).toBeVisible()
    expect(bundles.at(-1)).toMatchObject({
      name: 'e2e-new',
      installerVersion: LAUNCHER,
      dependencyPackages: { [tag(ROCKY)]: pkg(ROCKY) },
    })
  })
})

test.describe('launcher downloads', () => {
  // the prompt depends on the machine of the browser: 64-bit Linux, of an unknown distribution
  test.beforeEach(({ page }) =>
    page.addInitScript(() =>
      Object.defineProperty(Navigator.prototype, 'userAgentData', {
        get: () => ({
          platform: 'Linux',
          getHighEntropyValues: async () => ({ architecture: 'x86', bitness: '64' }),
        }),
      }),
    ),
  )

  test('the header asks which build to download when there are more', async ({ page, server }) => {
    await fakeStudio(page, server, [WINDOWS, LINUX, ROCKY])
    await page.goto(`/settings/bundles?bundle=${BUNDLE}`)
    const prompt = page.getByRole('button', { name: /Download launcher/ })
    await prompt.click()
    await expect(page.getByText(`Linux launcher ${LAUNCHER}`)).toBeVisible()
    await expect(page.getByRole('button', { name: /Linux download$/ })).toBeVisible()

    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: /Rocky Linux 9/ }).click()
    expect((await download).suggestedFilename()).toBe(installer(ROCKY))
    // downloaded once, so the header does not ask again
    await expect(prompt).toBeHidden()
  })

  test('the header downloads the only build right away', async ({ page, server }) => {
    await fakeStudio(page, server, [WINDOWS, LINUX])
    await page.goto(`/settings/bundles?bundle=${BUNDLE}`)
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: /Download launcher/ }).click()
    expect((await download).suggestedFilename()).toBe(installer(LINUX))
  })

  test('the downloads page offers every build', async ({ page, server }) => {
    await fakeStudio(page, server, [WINDOWS, MAC_ARM, LINUX, ROCKY])
    await page.goto('/account/downloads')
    for (const build of [WINDOWS, MAC_ARM, LINUX, ROCKY]) {
      await expect(page.getByText(installer(build))).toBeVisible()
    }

    await page.getByRole('button', { name: 'Linux: 2 builds' }).click()
    await expect(page.getByText(`Linux launcher ${LAUNCHER}`)).toBeVisible()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: /Rocky Linux 9.*download$/ }).click()
    expect((await download).suggestedFilename()).toBe(installer(ROCKY))
  })
})
