import { expect, test } from '@playwright/test'
import { getBundleDepGroups } from '../../src/helpers/bundleDepGroups'

const installer = (platform: string, distroShort?: string, arch?: string) => ({
  filename: ['ayon', platform, distroShort, arch].filter(Boolean).join('-'),
  version: '1.6.0',
  platform,
  distroShort,
  arch,
})
const installers = [
  installer('windows', undefined, 'x86_64'),
  installer('darwin', undefined, 'arm64'),
  installer('darwin', undefined, 'x86_64'),
  installer('linux', 'rocky9', 'x86_64'),
  installer('linux', 'ubuntu22', 'x86_64'),
  // another launcher version is left out
  { ...installer('linux', 'debian12', 'x86_64'), version: '1.5.0' },
]
const getGroups = (
  dependencyPackages: Record<string, string | null>,
  options: Partial<Parameters<typeof getBundleDepGroups>[0]> = {},
) =>
  getBundleDepGroups({
    installers,
    installerVersion: '1.6.0',
    dependencyPackages,
    packages: [],
    ...options,
  })

test('a bundle has one line for each platform', () => {
  const groups = getGroups({
    'windows-x86_64': 'win.zip',
    'darwin-arm64': 'arm.zip',
    'darwin-x86_64': 'intel.zip',
    linux: 'linux.zip',
    'linux-rocky9-x86_64': 'rocky.zip',
  })
  expect(groups.map((g) => [g.label, g.single?.text ?? g.summary])).toEqual([
    ['Windows', 'win.zip'],
    ['macOS', '2 packages'],
    ['Linux', '2 packages'],
  ])
  expect(groups[2].rows.map((r) => [r.label, r.text, r.isOwnPackage])).toEqual([
    ['Rocky Linux 9', 'rocky.zip', true],
    ['Ubuntu 22', 'Generic Linux', false],
    ['Generic Linux', 'linux.zip', true],
  ])
  expect(groups[2].rows[2].tooltip).toContain('Used by Ubuntu 22, older launchers')
})

test('the closed line counts the variants with a package', () => {
  const summary = (deps: Record<string, string | null>) => getGroups(deps)[2].summary
  expect(summary({})).toBe('No packages')
  expect(summary({ 'linux-rocky9-x86_64': 'rocky.zip' })).toBe('1 of 2 packages')
  expect(summary({ linux: 'linux.zip' })).toBe('2 variants, 1 package')
})

test('a platform with more variants can always get a generic package', () => {
  const [, , linux] = getGroups({ linux: null })
  expect(linux.rows.map((r) => [r.tag, r.text])).toEqual([
    ['linux-rocky9-x86_64', 'No package'],
    ['linux-ubuntu22-x86_64', 'No package'],
    ['linux', 'No package'],
  ])
})

test('a single variant edits the key its package comes from', () => {
  expect(getGroups({ windows: 'win.zip' })[0].single).toMatchObject({
    tag: 'windows',
    text: 'win.zip',
    isOwnPackage: true,
  })
  expect(getGroups({})[0].single).toMatchObject({ tag: 'windows-x86_64', text: 'No package' })
  // both keys are set, so both have to be reachable
  expect(getGroups({ windows: 'old.zip', 'windows-x86_64': 'win.zip' })[0].single).toBeNull()
})

test('skipped and unused packages have a warning', () => {
  const [, mac, linux] = getGroups(
    { darwin: 'intel.zip', 'linux-ubuntu20-x86_64': 'ubuntu20.zip' },
    { packages: [{ filename: 'intel.zip', platform: 'darwin', arch: 'x86_64' }] },
  )
  expect(mac.rows[0]).toMatchObject({ label: 'Apple Silicon', text: 'No package' })
  expect(mac.rows[0].warning).toContain('is skipped')
  expect(mac.rows[1].warning).toBeUndefined()
  const unused = linux.rows.find((r) => r.tag === 'linux-ubuntu20-x86_64')
  expect(unused).toMatchObject({ text: 'Not used', isOwnPackage: true })
  expect(unused?.warning).toContain('1.6.0')
})

test('labels keep the architecture only when it tells variants apart', () => {
  const [linux] = getGroups(
    {},
    {
      installers: [
        installer('linux', 'rocky9', 'x86_64'),
        installer('linux', 'rocky9', 'arm64'),
        installer('linux', 'ubuntu22', 'x86_64'),
      ],
    },
  )
  expect(linux.rows.map((r) => r.label)).toEqual([
    'Rocky Linux 9 (ARM64)',
    'Rocky Linux 9 (x86_64)',
    'Ubuntu 22',
    'Generic Linux',
  ])
})

test('packages stay visible without a launcher version', () => {
  const [windows] = getGroups({ windows: 'win.zip' }, { installerVersion: null })
  expect(windows.single).toMatchObject({ tag: 'windows', text: 'win.zip', warning: undefined })
})
