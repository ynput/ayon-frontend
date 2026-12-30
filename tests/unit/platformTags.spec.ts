import { expect, test } from '@playwright/test'
import {
  buildPlatformTag,
  findClientInstaller,
  getDistroCompatibilityHint,
  getInstallerVariantLabel,
  getManifestPlatformTag,
  getPlatformTagFallbacks,
  getPlatformTagLabel,
  isPlatformTagCompatible,
  parsePlatformTag,
  pickGenericManifest,
  resolveBundleDependencyPackage,
  sortPlatformTags,
} from '../../src/helpers/platformTags'

test('platform tags are parsed', () => {
  expect(parsePlatformTag('windows')).toEqual({ platform: 'windows', distro: null, arch: null })
  expect(parsePlatformTag('darwin-arm64')).toEqual({
    platform: 'darwin',
    distro: null,
    arch: 'arm64',
  })
  expect(parsePlatformTag('linux-rocky9')).toEqual({
    platform: 'linux',
    distro: 'rocky9',
    arch: null,
  })
  expect(parsePlatformTag('linux-rocky9-x86_64')).toEqual({
    platform: 'linux',
    distro: 'rocky9',
    arch: 'x86_64',
  })
  expect(parsePlatformTag('linux-x86_64')).toEqual({
    platform: 'linux',
    distro: null,
    arch: 'x86_64',
  })
})

test('invalid platform tags are refused', () => {
  for (const tag of [
    '',
    'macos',
    'windows-rocky9',
    'darwin-rocky9-arm64',
    'linux-Rocky9',
    'linux-rocky9-ubuntu22',
    'linux-rocky9-x86_64-extra',
    'linux-rocky9-i386',
  ]) {
    expect(parsePlatformTag(tag), tag).toBeNull()
  }
})

test('tags are built from manifests', () => {
  expect(buildPlatformTag({ platform: 'linux', distro: 'rocky9', arch: 'x86_64' })).toBe(
    'linux-rocky9-x86_64',
  )
  // distro is linux only
  expect(buildPlatformTag({ platform: 'darwin', distro: 'rocky9', arch: 'arm64' })).toBe(
    'darwin-arm64',
  )
  expect(getManifestPlatformTag({ platform: 'windows' })).toBe('windows')
  // manifests name the distribution distroShort
  expect(getManifestPlatformTag({ platform: 'linux', distroShort: 'rocky9', arch: 'x86_64' })).toBe(
    'linux-rocky9-x86_64',
  )
  expect(getManifestPlatformTag({ platform: 'linux', platformTag: 'linux-ubuntu22' })).toBe(
    'linux-ubuntu22',
  )
})

test('tags have readable labels', () => {
  expect(getPlatformTagLabel('linux-rocky9-x86_64')).toBe('Linux – Rocky Linux 9 (x86_64)')
  expect(getPlatformTagLabel('linux-rocky9')).toBe('Linux – Rocky Linux 9')
  expect(getPlatformTagLabel('linux-x86_64')).toBe('Linux (x86_64)')
  expect(getPlatformTagLabel('darwin-arm64')).toBe('macOS – Apple Silicon (ARM64)')
  expect(getPlatformTagLabel('darwin-x86_64')).toBe('macOS – Intel (x86_64)')
  expect(getPlatformTagLabel('windows-arm64')).toBe('Windows (ARM64)')
  expect(getPlatformTagLabel('windows')).toBe('Windows')
  expect(getPlatformTagLabel('something')).toBe('something')
})

test('installers are labelled by distribution, Mac type or platform', () => {
  expect(getInstallerVariantLabel('linux-rocky9-x86_64')).toBe('Rocky Linux 9 (x86_64)')
  expect(getInstallerVariantLabel('darwin-arm64')).toBe('Apple Silicon (ARM64)')
  expect(getInstallerVariantLabel('darwin')).toBe('macOS')
  expect(getInstallerVariantLabel('windows-x86_64')).toBe('Windows (x86_64)')
  expect(getInstallerVariantLabel('linux')).toBe('Linux')
})

test('enterprise linux builds name the compatible distributions', () => {
  expect(getDistroCompatibilityHint('rocky9')).toBe('Also for RHEL 9, AlmaLinux 9 (EL9)')
  expect(getDistroCompatibilityHint('almalinux8')).toBe('Also for RHEL 8, Rocky Linux 8 (EL8)')
  expect(getDistroCompatibilityHint('ubuntu22')).toBe('')
  expect(getDistroCompatibilityHint('rocky')).toBe('')
  expect(getDistroCompatibilityHint(null)).toBe('')
})

test('packages fit bundle keys of the same platform without conflicting variants', () => {
  expect(isPlatformTagCompatible('linux-rocky9-x86_64', 'linux-rocky9-x86_64')).toBe(true)
  expect(isPlatformTagCompatible('linux', 'linux-rocky9-x86_64')).toBe(true)
  expect(isPlatformTagCompatible('linux-rocky9', 'linux')).toBe(true)
  expect(isPlatformTagCompatible('linux-ubuntu22', 'linux-rocky9')).toBe(false)
  expect(isPlatformTagCompatible('darwin-arm64', 'darwin-x86_64')).toBe(false)
  expect(isPlatformTagCompatible('windows', 'linux')).toBe(false)
})

test('tags sort by platform, generic first', () => {
  expect(
    sortPlatformTags(['linux-rocky9', 'darwin-arm64', 'linux', 'windows', 'darwin', 'linux']),
  ).toEqual(['windows', 'darwin', 'darwin-arm64', 'linux', 'linux-rocky9'])
})

test('a client installer is picked only when it is unambiguous', () => {
  const winGeneric = { filename: 'win.exe', platform: 'windows' }
  const macArm = { filename: 'mac-arm.dmg', platform: 'darwin', arch: 'arm64' }
  const macIntel = { filename: 'mac-intel.dmg', platform: 'darwin', arch: 'x86_64' }
  const rocky = { filename: 'rocky.tar', platform: 'linux', distroShort: 'rocky9' }
  const ubuntu = { filename: 'ubuntu.tar', platform: 'linux', distroShort: 'ubuntu22' }
  const installers = [winGeneric, macArm, macIntel, rocky, ubuntu]

  expect(findClientInstaller(installers, { platform: 'windows', arch: 'x86_64' })).toBe(winGeneric)
  expect(findClientInstaller(installers, { platform: 'darwin', arch: 'arm64' })).toBe(macArm)
  // unknown architecture, two variants
  expect(findClientInstaller(installers, { platform: 'darwin', arch: null })).toBeNull()
  // unknown distro, two variants
  expect(findClientInstaller(installers, { platform: 'linux', arch: 'x86_64' })).toBeNull()
  expect(findClientInstaller([rocky], { platform: 'linux', arch: null })).toBe(rocky)
  // most specific wins over generic
  expect(
    findClientInstaller([{ filename: 'mac.dmg', platform: 'darwin' }, macArm], {
      platform: 'darwin',
      arch: 'arm64',
    }),
  ).toBe(macArm)
  expect(findClientInstaller(installers, { platform: null })).toBeNull()
})

test('a distribution build is not picked when the distribution is unknown', () => {
  const generic = { filename: 'linux.tar', platform: 'linux' }
  const genericX86 = { filename: 'linux-x86.tar', platform: 'linux', arch: 'x86_64' }
  const rocky = { filename: 'rocky.tar', platform: 'linux', distroShort: 'rocky9', arch: 'x86_64' }
  const ubuntu = { filename: 'ubuntu.tar', platform: 'linux', distroShort: 'ubuntu22' }
  const client = { platform: 'linux', arch: 'x86_64' }

  expect(findClientInstaller([generic, rocky], client)).toBeNull()
  expect(findClientInstaller([genericX86, rocky], client)).toBeNull()
  // a known architecture does not tell which distribution fits
  expect(findClientInstaller([rocky, ubuntu], client)).toBeNull()
  expect(findClientInstaller([generic, genericX86], client)).toBe(genericX86)
  // a known distribution still picks its own build
  expect(findClientInstaller([generic, rocky], { ...client, distroShort: 'rocky9' })).toBe(rocky)
  expect(findClientInstaller([generic, rocky], { ...client, distroShort: 'debian12' })).toBe(
    generic,
  )
})

test('the generic fallback package prefers x86_64 and no distro', () => {
  const arm = { filename: 'arm', platform: 'darwin', arch: 'arm64' }
  const intel = { filename: 'intel', platform: 'darwin', arch: 'x86_64' }
  expect(pickGenericManifest([arm, intel])).toBe(intel)
  expect(pickGenericManifest([arm])).toBe(arm)
  expect(pickGenericManifest([])).toBeNull()

  // a package for every architecture wins in any order
  const generic = { filename: 'generic', platform: 'darwin' }
  expect(pickGenericManifest([intel, generic])).toBe(generic)
  expect(pickGenericManifest([generic, intel])).toBe(generic)

  // without one, a package for every distribution wins over a distribution build
  const linuxX86 = { filename: 'linux-x86', platform: 'linux', arch: 'x86_64' }
  const rocky = { filename: 'rocky', platform: 'linux', distroShort: 'rocky9' }
  expect(pickGenericManifest([rocky, linuxX86])).toBe(linuxX86)
})

test('launchers look up bundle keys from the most specific one', () => {
  expect(getPlatformTagFallbacks('linux-rocky9-x86_64')).toEqual([
    'linux-rocky9-x86_64',
    'linux-rocky9',
    'linux-x86_64',
    'linux',
  ])
  expect(getPlatformTagFallbacks('darwin-arm64')).toEqual(['darwin-arm64', 'darwin'])
  expect(getPlatformTagFallbacks('windows')).toEqual(['windows'])
  expect(getPlatformTagFallbacks('invalid')).toEqual([])

  const deps = { linux: 'generic.zip', 'linux-rocky9': 'rocky.zip', darwin: null }
  expect(resolveBundleDependencyPackage('linux-rocky9-x86_64', deps)).toEqual({
    match: { key: 'linux-rocky9', packageName: 'rocky.zip' },
    skipped: [],
  })
  expect(resolveBundleDependencyPackage('linux-ubuntu22-x86_64', deps)).toEqual({
    match: { key: 'linux', packageName: 'generic.zip' },
    skipped: [],
  })
  expect(resolveBundleDependencyPackage('darwin-arm64', deps)).toEqual({
    match: null,
    skipped: [],
  })
})

test('bundle dependency packages of other variants are skipped', () => {
  const packages = [
    { filename: 'generic.zip', platform: 'linux' },
    { filename: 'rocky-x86.zip', platform: 'linux', distroShort: 'rocky9', arch: 'x86_64' },
    { filename: 'mac-x86.zip', platform: 'darwin', arch: 'x86_64' },
  ]
  const deps = { linux: 'generic.zip', 'linux-rocky9': 'rocky-x86.zip', darwin: 'mac-x86.zip' }

  expect(resolveBundleDependencyPackage('linux-rocky9-x86_64', deps, packages)).toEqual({
    match: { key: 'linux-rocky9', packageName: 'rocky-x86.zip' },
    skipped: [],
  })
  expect(resolveBundleDependencyPackage('linux-rocky9-arm64', deps, packages)).toEqual({
    match: { key: 'linux', packageName: 'generic.zip' },
    skipped: [
      { key: 'linux-rocky9', packageName: 'rocky-x86.zip', packageTag: 'linux-rocky9-x86_64' },
    ],
  })
  expect(resolveBundleDependencyPackage('darwin-arm64', deps, packages)).toEqual({
    match: null,
    skipped: [{ key: 'darwin', packageName: 'mac-x86.zip', packageTag: 'darwin-x86_64' }],
  })
  // unknown package (not loaded) is not checked
  expect(resolveBundleDependencyPackage('darwin-arm64', deps).match).toEqual({
    key: 'darwin',
    packageName: 'mac-x86.zip',
  })
})
