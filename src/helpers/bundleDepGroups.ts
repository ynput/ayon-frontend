// Groups the dependency packages of a bundle by platform (Windows, macOS, Linux).
import {
  comparePlatformTags,
  getManifestPlatformTag,
  getPlatformLabel,
  getPlatformTagLabel,
  getPlatformTagVariantLabel,
  isGenericPlatformTag,
  resolveBundleDependencyPackage,
  type PlatformManifest,
} from './platformTags'

type Installer = PlatformManifest & { filename: string; version: string }
type Package = PlatformManifest & { filename: string }

// one bundle key (platform tag)
export type BundleDepRow = {
  tag: string
  label: string
  text: string
  // the text is the package set for this key, not a fallback or a note
  isOwnPackage: boolean
  tooltip: string
  warning?: string
}

export type BundleDepGroup = {
  platform: string
  label: string
  // how many variants have a package, for the closed group
  summary: string
  rows: BundleDepRow[]
  // the only package of the platform, shown on the platform line without rows
  single: BundleDepRow | null
}

const toLines = (lines: (string | undefined)[]) => lines.filter(Boolean).join('\n')

const getGenericLabel = (platform: string) => `Generic ${getPlatformLabel(platform)}`

// the label of a fallback key: "Generic Linux", "Rocky Linux 9"
const getKeyLabel = (tag: string) =>
  isGenericPlatformTag(tag) ? getGenericLabel(tag) : getPlatformTagVariantLabel(tag)

// "Rocky Linux 9 (x86_64)" -> "Rocky Linux 9", unless the platform has it for more architectures
const getShortLabel = (tag: string, platformTags: string[]) => {
  const shorten = (t: string) => getKeyLabel(t).replace(/ \([^)]+\)$/, '')
  const label = shorten(tag)
  return platformTags.some((t) => t !== tag && shorten(t) === label) ? getKeyLabel(tag) : label
}

const getSummary = (packageNames: (string | undefined)[]) => {
  const total = packageNames.length
  const found = packageNames.filter(Boolean)
  const unique = new Set(found).size
  if (!found.length) return total ? 'No packages' : ''
  if (found.length < total) return `${found.length} of ${total} packages`
  const packages = `${unique} package${unique === 1 ? '' : 's'}`
  return unique < total ? `${total} variants, ${packages}` : packages
}

export const getBundleDepGroups = ({
  installers,
  installerVersion,
  dependencyPackages,
  packages,
}: {
  installers: Installer[]
  installerVersion?: string | null
  dependencyPackages: Record<string, string | null | undefined>
  packages: Package[]
}): BundleDepGroup[] => {
  // the installers of the bundle's launcher version, one for each variant
  const variants = new Map<string, string>()
  for (const installer of installers) {
    if (!installerVersion || installer.version !== installerVersion) continue
    const tag = getManifestPlatformTag(installer)
    if (!variants.has(tag)) variants.set(tag, installer.filename)
  }
  const setKeys = Object.keys(dependencyPackages).filter((key) => dependencyPackages[key])
  const platforms = new Set([...variants.keys(), ...setKeys].map((tag) => tag.split('-')[0]))

  return [...platforms].sort(comparePlatformTags).map((platform) => {
    const isOfPlatform = (tag: string) => tag.split('-')[0] === platform
    const variantTags = [...variants.keys()].filter(isOfPlatform).sort(comparePlatformTags)
    // keys with a package that are not a variant's own key: fallbacks and unused ones
    const otherKeys = setKeys.filter((key) => isOfPlatform(key) && !variants.has(key))

    const resolved = new Map(
      variantTags.map((tag) => [
        tag,
        resolveBundleDependencyPackage(tag, dependencyPackages, packages),
      ]),
    )

    // the generic key can be set for all variants at once, so it has a row without a package too
    const canAddGeneric = !variants.has(platform) && !otherKeys.includes(platform)
    const otherTags = [...otherKeys, ...(canAddGeneric ? [platform] : [])].sort((a, b) =>
      // generic last, it is what the variants above fall back to
      a === platform ? 1 : b === platform ? -1 : comparePlatformTags(a, b),
    )
    const platformTags = [...variantTags, ...otherTags]

    const variantRows = variantTags.map((tag): BundleDepRow => {
      const { match, skipped } = resolved.get(tag)!
      const isOwnPackage = match?.key === tag
      return {
        tag,
        label: getShortLabel(tag, platformTags),
        text: !match ? 'No package' : isOwnPackage ? match.packageName : getKeyLabel(match.key),
        isOwnPackage,
        tooltip: toLines([
          getPlatformTagLabel(tag),
          `Installer: ${variants.get(tag)}`,
          match
            ? `Package: ${match.packageName}${isOwnPackage ? '' : ` (${getKeyLabel(match.key)})`}`
            : 'No dependency package',
        ]),
        warning:
          skipped
            .map(
              ({ key, packageTag }) =>
                `Package of ${getKeyLabel(key)} is skipped, it is built for ${getPlatformTagLabel(
                  packageTag,
                )}`,
            )
            .join('. ') || undefined,
      }
    })

    const otherRows = otherTags.map((tag): BundleDepRow => {
      const packageName = dependencyPackages[tag]
      const label = getShortLabel(tag, platformTags)
      if (!packageName) {
        return {
          tag,
          label,
          text: 'No package',
          isOwnPackage: false,
          tooltip: 'Used by variants without their own package',
        }
      }
      const users = variantTags
        .filter((variant) => resolved.get(variant)?.match?.key === tag)
        .map((variant) => getShortLabel(variant, platformTags))
      // older launchers read only the plain platform key
      if (tag === platform && variantTags.length) users.push('older launchers')
      const isUnused = !!installerVersion && !users.length
      return {
        tag,
        label,
        text: isUnused ? 'Not used' : packageName,
        isOwnPackage: true,
        tooltip: toLines([
          getPlatformTagLabel(tag),
          `Package: ${packageName}`,
          users.length ? `Used by ${users.join(', ')}` : undefined,
        ]),
        warning: isUnused
          ? `No installer of launcher ${installerVersion} uses this package`
          : undefined,
      }
    })

    // one variant with its only package (or none), or one key without a variant
    let single: BundleDepRow | null = null
    if (variantTags.length === 1) {
      const { match, skipped } = resolved.get(variantTags[0])!
      if (!skipped.length && otherKeys.every((key) => key === match?.key)) {
        single = {
          ...variantRows[0],
          // edits the key the package comes from
          tag: match?.key ?? variantTags[0],
          text: match?.packageName ?? 'No package',
          isOwnPackage: !!match,
        }
      }
    } else if (!variantTags.length && otherKeys.length === 1) {
      single = otherRows.find((row) => row.tag === otherKeys[0]) ?? null
    }

    return {
      platform,
      label: getPlatformLabel(platform),
      summary: getSummary(
        variantTags.length
          ? variantTags.map((tag) => resolved.get(tag)?.match?.packageName)
          : otherKeys.map((key) => dependencyPackages[key] || undefined),
      ),
      rows: [...variantRows, ...otherRows],
      single,
    }
  })
}
