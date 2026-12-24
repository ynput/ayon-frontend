// The comparisons start up needs for addon and server versions, with semver's rules
// (tests/unit/versions.spec.ts compares them). semver itself is only loaded by the pages that
// need more of it.
const VERSION = /^[v=\s]*(\d+)\.(\d+)\.(\d+)(?:-([\dA-Za-z.-]+))?(?:\+[\dA-Za-z.-]+)?\s*$/

const parseVersion = (version: string) => {
  const match = version.match(VERSION)
  if (!match) throw new TypeError(`Invalid Version: ${version}`)
  return { release: match.slice(1, 4).map(Number), prerelease: match[4]?.split('.') ?? [] }
}

const comparePrereleaseParts = (a: string | undefined, b: string | undefined) => {
  if (a === b) return 0
  // `dev` comes before `dev.1`
  if (a === undefined) return -1
  if (b === undefined) return 1
  const [aIsNumber, bIsNumber] = [/^\d+$/.test(a), /^\d+$/.test(b)]
  if (aIsNumber && bIsNumber) return Number(a) - Number(b)
  // numbers come before words
  if (aIsNumber !== bIsNumber) return aIsNumber ? -1 : 1
  return a < b ? -1 : 1
}

/** `version >= minVersion`. Throws for a version that isn't `major.minor.patch`. */
export const isVersionAtLeast = (version: string, minVersion: string): boolean => {
  const a = parseVersion(version)
  const b = parseVersion(minVersion)
  for (const i of [0, 1, 2]) {
    if (a.release[i] !== b.release[i]) return a.release[i] > b.release[i]
  }
  // a prerelease comes before its release
  if (!a.prerelease.length || !b.prerelease.length)
    return !a.prerelease.length || !!b.prerelease.length
  for (let i = 0; i < Math.max(a.prerelease.length, b.prerelease.length); i++) {
    const difference = comparePrereleaseParts(a.prerelease[i], b.prerelease[i])
    if (difference) return difference > 0
  }
  return true
}

/** the release a version belongs to: `1.6.9` for `1.6.9-dev`, `0.0.0` for one without numbers */
export const getReleaseVersion = (version: string): string => {
  const match = version.match(/(?:^|\D)(\d{1,16})(?:\.(\d{1,16}))?(?:\.(\d{1,16}))?(?:$|\D)/)
  return match ? `${+match[1]}.${+(match[2] ?? 0)}.${+(match[3] ?? 0)}` : '0.0.0'
}
