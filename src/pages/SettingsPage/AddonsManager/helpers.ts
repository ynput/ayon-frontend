import compare from 'semver/functions/compare'
import valid from 'semver/functions/valid'
import type { AddonListItem, BundleModel, VersionInfo } from '@shared/api'
import type { TableDataItem } from './useGetTableData'

// a version that is only in bundles has no info of its own
type AddonVersion = VersionInfo & { bundles: Map<string, BundleModel> }

// addon name > version > the version and the bundles it is in
export type AddonsVersionsBundles = Map<string, Map<string | null, AddonVersion>>

export const transformAddonsWithBundles = (
  addons: AddonListItem[] = [],
  bundles: BundleModel[] = [],
): AddonsVersionsBundles => {
  const result: AddonsVersionsBundles = new Map()

  // we invert bundles to list addons by version and then by bundle
  bundles.forEach((item) => {
    Object.entries(item.addons || {}).forEach(([addonName, version]) => {
      const versions = result.get(addonName) || new Map<string | null, AddonVersion>()
      result.set(addonName, versions)
      const addonVersion = versions.get(version) || { bundles: new Map() }
      versions.set(version, addonVersion)
      addonVersion.bundles.set(item.name, item)
    })
  })

  // merge in remaining addons and versions from addons (these are versions that are not in bundles)
  addons.forEach((addon) => {
    Object.entries(addon.versions).forEach(([versionName, version]) => {
      const versions = result.get(addon.name) || new Map<string | null, AddonVersion>()
      result.set(addon.name, versions)
      // a version that is in bundles keeps them
      const bundles = versions.get(versionName)?.bundles || new Map()
      versions.set(versionName, { bundles, ...version })
    })
  })

  // sort result by key alphabetically
  const sortedResult = new Map([...result.entries()].sort())

  return sortedResult
}

const statuses = [
  ['dev', 'isDev'],
  ['staging', 'isStaging'],
  ['production', 'isProduction'],
] as const

export const transformAddonsTable = (addons: AddonsVersionsBundles) => {
  const tableData: TableDataItem[] = []
  addons.forEach((versionsMap, addonName) => {
    const status: string[] = []
    if (versionsMap.size > 0) {
      const versionsArray = Array.from(versionsMap.values())

      statuses.forEach(([s, key]) => {
        if (
          versionsArray.some((version) =>
            Array.from(version.bundles.values()).some((bundle) => bundle[key]),
          )
        ) {
          status.push(s)
        }
      })
      if (status.length === 0 && versionsArray.some((v) => v.bundles?.size > 0)) {
        status.push('active')
      }
      // check if any of the versions are broken
      if (versionsArray.some((v) => v.isBroken)) {
        status.push('error')
      }
    }
    tableData.push({ name: addonName, status })
  })
  return tableData
}

// data: map of the addons, versions, bundles
// get map of unique versions for addons
export const getVersionsForAddons = (data: AddonsVersionsBundles, addons: string[] = []) => {
  const result = new Map<string, AddonVersion>()

  addons.forEach((addonName) => {
    data.get(addonName)?.forEach((version, versionName) => {
      result.set(addonName + ' ' + versionName, version)
    })
  })

  return result
}

// versions: maps of the versions
export const transformVersionsTable = (
  data: AddonsVersionsBundles,
  addons: string[] = [],
  deletedVersions: string[],
) => {
  const versionSort = (sortOrder: number) => (a: TableDataItem, b: TableDataItem) => {
    const { version: aName = '' } = a
    const { version: bName = '' } = b
    const aVersion = aName.split(' ')[1]
    const bVersion = bName.split(' ')[1]
    const fallbackCompare = () =>
      sortOrder === 1 ? aName.localeCompare(bName) : bName.localeCompare(aName)

    // check if either version is null/undefined
    if (!aVersion || !bVersion) {
      return fallbackCompare()
    }

    // check the versions are valid before comparing
    if (!valid(aVersion) || !valid(bVersion)) {
      return fallbackCompare()
    }

    // Check if both versions are valid semver before comparing
    if (compare(aVersion, aVersion) !== 0 || compare(bVersion, bVersion) !== 0) {
      return fallbackCompare()
    }

    const compareResult = compare(aVersion, bVersion)
    return sortOrder === 1 ? compareResult : -1 * compareResult
  }

  const versionsMap = getVersionsForAddons(data, addons)

  const tableData: TableDataItem[] = []
  versionsMap.forEach((version, versionName) => {
    const status: string[] = []
    let tooltip: string | undefined
    let suffix: string | undefined
    if (deletedVersions.includes(versionName)) {
      status.push('error')
      suffix = '(deleted)'
      tooltip = 'Restarting the server will remove it from the list.'
    } else {
      const bundlesArray = Array.from(version.bundles.values())

      statuses.forEach(([s, key]) => {
        if (bundlesArray.some((bundle) => bundle[key])) {
          status.push(s)
        }
      })
      if (status.length === 0 && bundlesArray.length > 0) {
        status.push('active')
      }
      // check if version is broken
      if (version.isBroken) {
        status.push('error')
        suffix = '(broken)'
        tooltip = 'Addon failed to load. Check logs for details' //JSON.stringify(version.reason)
        // TODO: allow rendering reason in pre or markdown
      }
    }

    tableData.push({ version: versionName, status, tooltip, suffix })
  })
  tableData.sort(versionSort(-1))
  return [versionsMap, tableData, versionSort] as const
}

// returns map of unique bundles for addons and versions
export const getUniqueBundlesForAddonsAndVersions = (
  data: AddonsVersionsBundles,
  addons: string[] = [],
  versions: string[] = [],
) => {
  const result = new Map<string, BundleModel>()

  addons.forEach((addonName) => {
    data.get(addonName)?.forEach((version, versionName) => {
      if (versions.includes(addonName + ' ' + versionName)) {
        version.bundles.forEach((bundle, bundleName) => {
          if (!result.has(bundleName)) {
            result.set(bundleName, bundle)
          }
        })
      }
    })
  })

  return result
}

// bundles: map of the bundles
export const transformBundlesTable = (
  data: AddonsVersionsBundles,
  addons: string[] = [],
  versions: string[] = [],
) => {
  const bundlesMap = getUniqueBundlesForAddonsAndVersions(data, addons, versions)

  const tableData: TableDataItem[] = []
  bundlesMap.forEach((bundle, bundleName) => {
    const status: string[] = []
    statuses.forEach(([s, key]) => {
      if (bundle[key]) {
        status.push(s)
      }
    })
    tableData.push({ name: bundleName, status })
  })

  return tableData
}
