import React, { useMemo } from 'react'
import { compareBuild, coerce } from 'semver'
import { Icon, VersionSelect } from '@ynput/ayon-react-components'
import { LatestIcon } from './Bundles.styled'
import type { Addon as SharedAddon } from './types'

export const AddonListItem: React.FC<{
  version?: string | null
  setVersion: (v: string | null) => void
  selection: any[] | any
  addons?: SharedAddon[]
  versions: string[]
  isDev?: boolean
  addonName: string
  latestVersion?: string
}> = ({ version, setVersion, selection, addons = [], versions, addonName, latestVersion }) => {
  const options = useMemo(() => {
    // Normalize selection to always be an array
    const selectionArray = Array.isArray(selection) ? selection : [selection]
    const isCurrentAddonSelected = selectionArray.some((s) => s?.name === addonName)

    return selectionArray.length > 1 && isCurrentAddonSelected
      ? selectionArray.map((s) => {
          const foundAddon = addons.find((a) => a.name === s.name)
          if (!foundAddon) return ['NONE']
          const versionList = Object.keys(foundAddon.versions || {})
          versionList.sort((a, b) => -1 * compareBuild(a, b))
          return [...versionList, 'NONE']
        })
      : [[...versions.sort((a, b) => -1 * compareBuild(a, b)), 'NONE']]
  }, [selection, addons, addonName, versions])

  const showLatestIcon = latestVersion && version !== latestVersion

  return (
    <>
      <VersionSelect
        style={{ width: '100%', height: 32 }}
        buttonStyle={{ zIndex: 0 }}
        versions={options}
        value={version ? [version] : []}
        placeholder="NONE"
        onChange={(e: string[]) => setVersion(e[0] || null)}
      />
      <LatestIcon
        data-tooltip-delay={0}
        style={{ marginLeft: 3, visibility: showLatestIcon ? 'visible' : 'hidden' }}
        data-tooltip={showLatestIcon ? 'Latest installed version: ' + latestVersion : undefined}
        icon="info"
      />
    </>
  )
}

export const AddonItem: React.FC<{ currentVersion?: string | null; latestVersion?: string }> = ({
  currentVersion,
  latestVersion,
}) => {
  const isCurrentLatest = currentVersion === latestVersion
  return (
    <>
      <span>{currentVersion}</span>
      {!isCurrentLatest && (
        <LatestIcon
          data-tooltip-delay={0}
          data-tooltip={'Latest installed version: ' + latestVersion}
          icon="info"
        />
      )}
    </>
  )
}

type VersionCellAddon = Omit<SharedAddon, 'version'> & { version?: string | null }

// version column of the bundle addons tables
export const AddonVersionCell: React.FC<{
  addon: VersionCellAddon
  isProject?: boolean
  readOnly?: boolean
  productionVersion?: string | null
  selection: any[] | any
  addons?: SharedAddon[]
  onSetVersion: (addonName: string, version: string | null, isServer: boolean) => void
}> = ({ addon, isProject, readOnly, productionVersion, selection, addons, onSetVersion }) => {
  const currentVersion = addon.version
  const latestVersion = Object.keys(addon.versions || {}).sort((a, b) => {
    const comparison = -1 * compareBuild(coerce(a) ?? a, coerce(b) ?? b)
    return comparison === 0 ? b.localeCompare(a) : comparison
  })[0]

  // Display logic for project bundles
  if (isProject) {
    // Inheriting from the studio bundle (undefined currentVersion or override is not possible)
    // TODO: compare with staging version if we're showing a staging project bundle
    if (currentVersion === undefined || !addon.projectCanOverrideAddonVersion) {
      return (
        <span style={{ color: '#666' }}>
          <Icon icon="lock" />
          {productionVersion || 'NONE'}
          {!addon.projectCanOverrideAddonVersion && ' (cannot override)'}
        </span>
      )
    }

    // when currentVersion is set, show it in orange to indicate project override
    return <span style={{ color: 'orange' }}>{currentVersion || 'NONE'}</span>
  }

  // Display logic for normal bundles
  if (readOnly && addon.addonType === 'pipeline')
    return <AddonItem latestVersion={latestVersion} currentVersion={currentVersion} />

  return (
    <AddonListItem
      key={addon.name}
      version={currentVersion}
      selection={selection}
      addons={addons}
      setVersion={(version) =>
        onSetVersion(addon.name, version || null, addon.addonType === 'server')
      }
      versions={Object.keys(addon.versions || {})}
      addonName={addon.name}
      latestVersion={latestVersion}
    />
  )
}
