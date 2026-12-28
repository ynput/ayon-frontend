// Platform tags identify a variant of a launcher installer or dependency package:
// `{platform}[-{distro}][-{arch}]`, e.g. `windows`, `darwin-arm64`, `linux-rocky9-x86_64`.
// A plain platform (`windows`, `linux`, `darwin`) is the generic variant and the fallback
// that older launchers read from bundles.

export type Platform = 'windows' | 'linux' | 'darwin'
export type Arch = 'x86_64' | 'arm64'

export const PLATFORMS: Platform[] = ['windows', 'linux', 'darwin']
export const ARCHS: Arch[] = ['x86_64', 'arm64']

export type PlatformTagParts = {
  platform: Platform
  distro: string | null
  arch: Arch | null
}

// anything with platform, distribution and arch (installers, dependency packages, release manifests)
export type PlatformManifest = {
  platform: string
  distroShort?: string | null
  arch?: string | null
  platformTag?: string | null
}

const DISTRO_REGEX = /^[a-z0-9]+$/

const isPlatform = (value: string): value is Platform => PLATFORMS.includes(value as Platform)
const isArch = (value?: string | null): value is Arch => !!value && ARCHS.includes(value as Arch)

// returns null when the tag is not valid
export const parsePlatformTag = (tag?: string | null): PlatformTagParts | null => {
  if (!tag) return null
  const [platform, ...rest] = tag.split('-')
  if (!isPlatform(platform) || rest.length > 2) return null

  let arch: Arch | null = null
  if (rest.length && isArch(rest[rest.length - 1])) {
    arch = rest.pop() as Arch
  }
  if (rest.length > 1) return null

  const distro = rest[0] ?? null
  if (distro !== null) {
    if (platform !== 'linux' || !DISTRO_REGEX.test(distro) || isArch(distro)) return null
  }

  return { platform, distro, arch }
}

export const isPlatformTag = (tag?: string | null): boolean => !!parsePlatformTag(tag)

// is the tag a plain platform (generic variant)
export const isGenericPlatformTag = (tag?: string | null): boolean => !!tag && isPlatform(tag)

export const buildPlatformTag = ({
  platform,
  distro,
  arch,
}: {
  platform: string
  distro?: string | null
  arch?: string | null
}): string => {
  const parts = [platform]
  // distro is only used on linux
  if (distro && platform === 'linux') parts.push(distro)
  if (arch) parts.push(arch)
  return parts.join('-')
}

// platform tag of an installer or dependency package
// (older servers do not send platformTag, distroShort or arch)
export const getManifestPlatformTag = (manifest: PlatformManifest): string =>
  manifest.platformTag ||
  buildPlatformTag({
    platform: manifest.platform,
    distro: manifest.distroShort,
    arch: manifest.arch,
  })

export const getPlatformLabel = (platform?: string | null): string => {
  switch (platform) {
    case 'windows':
      return 'Windows'
    case 'darwin':
      return 'macOS'
    case 'linux':
      return 'Linux'
    default:
      return platform || ''
  }
}

const DISTRO_NAMES: Record<string, string> = {
  rocky: 'Rocky Linux',
  ubuntu: 'Ubuntu',
  debian: 'Debian',
  centos: 'CentOS',
  alma: 'AlmaLinux',
  almalinux: 'AlmaLinux',
  rhel: 'RHEL',
  fedora: 'Fedora',
  opensuse: 'openSUSE',
  arch: 'Arch',
}

// Red Hat Enterprise Linux and its rebuilds are binary compatible within a major version
const EL_DISTROS = ['rocky', 'alma', 'almalinux', 'rhel', 'centos']

// rocky9 -> ['rocky', '9']
const splitDistro = (distro: string): [string, string] => {
  const match = distro.match(/^([a-z]+?)(\d+)$/)
  return match ? [match[1], match[2]] : [distro, '']
}

// rocky9 -> Rocky Linux 9
export const getDistroLabel = (distro: string): string => {
  const [name, version] = splitDistro(distro)
  const label = DISTRO_NAMES[name] || name.charAt(0).toUpperCase() + name.slice(1)
  return version ? `${label} ${version}` : label
}

// which other distributions the build runs on, e.g. rocky9 -> "Also for RHEL 9 and AlmaLinux 9"
// empty string when there is nothing to add
export const getDistroCompatibilityHint = (distro?: string | null): string => {
  if (!distro) return ''
  const [name, version] = splitDistro(distro)
  if (!version || !EL_DISTROS.includes(name)) return ''
  const others = ['RHEL', 'AlmaLinux', 'Rocky Linux'].filter(
    (other) => other !== DISTRO_NAMES[name],
  )
  return `Also for ${others.map((other) => `${other} ${version}`).join(', ')} (EL${version})`
}

export const getArchLabel = (arch: string, platform?: string | null): string => {
  if (platform === 'darwin') {
    // the name Mac users know, with the architecture used on the other platforms
    if (arch === 'arm64') return 'Apple Silicon (ARM64)'
    if (arch === 'x86_64') return 'Intel (x86_64)'
  }
  if (arch === 'arm64') return 'ARM64'
  return arch
}

// label of the variant without the platform, e.g. "Rocky Linux 9 (x86_64)", "Apple Silicon (ARM64)"
// empty string for the generic variant
export const getPlatformTagVariantLabel = (tag: string): string => {
  const parts = parsePlatformTag(tag)
  if (!parts) return tag
  const { platform, distro, arch } = parts
  const archLabel = arch ? getArchLabel(arch, platform) : ''

  if (platform === 'darwin') return archLabel
  if (distro) return archLabel ? `${getDistroLabel(distro)} (${archLabel})` : getDistroLabel(distro)
  return archLabel
}

// full label, e.g. "Linux – Rocky 9 (x86_64)", "macOS – Apple Silicon (ARM64)", "Windows (ARM64)"
export const getPlatformTagLabel = (tag: string): string => {
  const parts = parsePlatformTag(tag)
  if (!parts) return tag
  const { platform, distro, arch } = parts
  const platformLabel = getPlatformLabel(platform)
  const variantLabel = getPlatformTagVariantLabel(tag)

  if (!variantLabel) return platformLabel
  if (platform === 'darwin' || distro) return `${platformLabel} – ${variantLabel}`
  return arch ? `${platformLabel} (${variantLabel})` : platformLabel
}

// label of an installer next to its platform logo: the distribution or Mac type,
// otherwise the platform, e.g. "Rocky Linux 9 (x86_64)", "Apple Silicon (ARM64)", "Windows (x86_64)"
export const getInstallerVariantLabel = (tag: string): string => {
  const parts = parsePlatformTag(tag)
  if (!parts) return tag
  if (parts.distro || (parts.platform === 'darwin' && parts.arch)) {
    return getPlatformTagVariantLabel(tag)
  }
  return getPlatformTagLabel(tag)
}

// helps to pick an installer variant when the browser can't tell which one fits
export const INSTALLER_CHOICE_HINTS: Record<string, string> = {
  linux: 'Pick the build of your Linux distribution.',
  darwin: 'Not sure? Apple menu → About This Mac shows "Chip: Apple M…" on Apple Silicon.',
  windows: 'Pick the build for your processor.',
}

// compact label for small tags, e.g. "macOS arm64", "linux rocky9 x86_64"
export const getPlatformTagShortLabel = (tag: string): string => {
  const [platform, ...rest] = tag.split('-')
  return [platform === 'darwin' ? 'macOS' : platform, ...rest].join(' ')
}

// sort tags by platform (windows, darwin, linux), then alphabetically (generic tag first)
const PLATFORM_ORDER: Record<string, number> = { windows: 0, darwin: 1, linux: 2 }
export const comparePlatformTags = (a: string, b: string): number => {
  const oa = PLATFORM_ORDER[a.split('-')[0]] ?? 3
  const ob = PLATFORM_ORDER[b.split('-')[0]] ?? 3
  if (oa !== ob) return oa - ob
  return a.localeCompare(b)
}

export const sortPlatformTags = (tags: string[]): string[] =>
  Array.from(new Set(tags)).sort(comparePlatformTags)

// unique platforms in the order windows, darwin, linux
export const getUniquePlatforms = (manifests: PlatformManifest[]): string[] =>
  Array.from(new Set(manifests.map((m) => m.platform))).sort(
    (a, b) => (PLATFORM_ORDER[a] ?? 3) - (PLATFORM_ORDER[b] ?? 3),
  )

// Can a package with `packageTag` be assigned to a bundle key `keyTag`?
// Same platform and distro/arch do not conflict: equal, or not set on one of the sides
// (a generic package fits any variant key, a generic key accepts any package of the platform).
export const isPlatformTagCompatible = (packageTag: string, keyTag: string): boolean => {
  const pkg = parsePlatformTag(packageTag)
  const key = parsePlatformTag(keyTag)
  if (!pkg || !key) return false
  if (pkg.platform !== key.platform) return false
  if (pkg.distro && key.distro && pkg.distro !== key.distro) return false
  if (pkg.arch && key.arch && pkg.arch !== key.arch) return false
  return true
}

export const isManifestCompatibleWithKey = (manifest: PlatformManifest, keyTag: string): boolean =>
  isPlatformTagCompatible(getManifestPlatformTag(manifest), keyTag)

// Bundle keys a launcher looks up, most specific first (same order as the launcher):
// linux-rocky9-x86_64 -> linux-rocky9 -> linux-x86_64 -> linux. Never another distro or arch.
export const getPlatformTagFallbacks = (tag: string): string[] => {
  const parts = parsePlatformTag(tag)
  if (!parts) return []
  const { platform, distro, arch } = parts
  const tags = [
    buildPlatformTag({ platform, distro, arch }),
    buildPlatformTag({ platform, distro }),
    buildPlatformTag({ platform, arch }),
    platform,
  ]
  return Array.from(new Set(tags))
}

export type BundleDependencyPackageMatch = { key: string; packageName: string }
export type SkippedBundleDependencyPackage = BundleDependencyPackageMatch & { packageTag: string }

// The bundle key (and its package) a launcher with `tag` uses, `match` is null when none fits.
// Same as the launcher, a key is skipped when its package is built for another distribution or
// architecture (e.g. an x86_64 package on the plain "darwin" key for an arm64 launcher).
// Packages that are not in `packages` (not loaded yet) are not checked.
export const resolveBundleDependencyPackage = (
  tag: string,
  dependencyPackages: Record<string, string | null | undefined>,
  packages: (PlatformManifest & { filename: string })[] = [],
): { match: BundleDependencyPackageMatch | null; skipped: SkippedBundleDependencyPackage[] } => {
  const skipped: SkippedBundleDependencyPackage[] = []
  for (const key of getPlatformTagFallbacks(tag)) {
    const packageName = dependencyPackages[key]
    if (!packageName) continue
    const manifest = packages.find((p) => p.filename === packageName)
    const packageTag = manifest ? getManifestPlatformTag(manifest) : null
    if (packageTag && !isPlatformTagCompatible(packageTag, tag)) {
      skipped.push({ key, packageName, packageTag })
      continue
    }
    return { match: { key, packageName }, skipped }
  }
  return { match: null, skipped }
}

//
// Client (browser) detection
//

// platform of the browser, null when unknown
export const detectClientPlatform = (): Platform | null => {
  // @ts-ignore - userAgentData is not in all TS DOM libs (Chromium only)
  const uaPlatform: string | undefined = navigator.userAgentData?.platform
  const source = (uaPlatform || navigator.userAgent || '').toLowerCase()
  if (source.includes('win')) return 'windows'
  if (source.includes('mac')) return 'darwin'
  if (source.includes('linux')) return 'linux'
  return null
}

// CPU architecture of the browser, null when unknown.
// Only Chromium exposes it (userAgentData). Safari always reports an Intel mac,
// so on macOS only a reported arm architecture is trusted.
export const detectClientArch = async (platform: Platform | null): Promise<Arch | null> => {
  try {
    // @ts-ignore - userAgentData is not in all TS DOM libs (Chromium only)
    const uaData = navigator.userAgentData
    if (!uaData?.getHighEntropyValues) return null
    const { architecture, bitness } = await uaData.getHighEntropyValues(['architecture', 'bitness'])
    if (bitness && bitness !== '64') return null
    if (architecture === 'arm') return 'arm64'
    if (architecture === 'x86' && platform !== 'darwin') return 'x86_64'
    return null
  } catch {
    return null
  }
}

// Pick the installer for the client: same platform, distro/arch equal or generic (not set),
// most specific one wins. Unknown client values (null) accept any installer value, but installers
// that differ in an unknown value can't be told apart (e.g. a generic Linux build and a Rocky
// Linux one when the distribution is unknown), so they give no result and the user has to choose.
export const findClientInstaller = <T extends PlatformManifest>(
  installers: T[],
  client: { platform: string | null; distroShort?: string | null; arch?: string | null },
): T | null => {
  if (!client.platform) return null
  const fields = ['distroShort', 'arch'] as const
  const knownFields = fields.filter((field) => client[field])
  const unknownFields = fields.filter((field) => !client[field])

  const candidates = installers.filter(
    (i) =>
      i.platform === client.platform &&
      knownFields.every((field) => !i[field] || i[field] === client[field]),
  )
  for (const field of unknownFields) {
    if (new Set(candidates.map((i) => i[field] || null)).size > 1) return null
  }

  const getScore = (installer: T) => knownFields.filter((field) => installer[field]).length
  const best = Math.max(...candidates.map(getScore))
  const bestInstallers = candidates.filter((i) => getScore(i) === best)
  return bestInstallers.length === 1 ? bestInstallers[0] : null
}

// The package used for a plain platform key (generic fallback read by older launchers):
// a package without distro and arch fits every launcher, so it always wins. Otherwise prefer
// x86_64 over other architectures (older launchers are x86_64 builds), then without distro.
export const pickGenericManifest = <T extends PlatformManifest>(manifests: T[]): T | null => {
  if (!manifests.length) return null
  const rank = (m: T) =>
    (m.arch && m.arch !== 'x86_64' ? 4 : 0) + (m.distroShort ? 2 : 0) + (m.arch ? 1 : 0)
  return [...manifests].sort((a, b) => rank(a) - rank(b))[0]
}
