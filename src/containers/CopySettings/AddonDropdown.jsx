import { useMemo } from 'react'
import { toast } from 'react-toastify'
import { Dropdown } from '@ynput/ayon-react-components'
import { useListAddonsQuery } from '@shared/api'
import { useGetAddonSettingsVersionsQuery } from '@queries/addonSettings'
import { compareBuild, coerce } from 'semver'

// includeStoredVersions: also list versions that are not installed,
// but still have settings stored in the database (used as a copy source)
const AddonDropdown = ({
  addonName,
  addonVersion,
  setAddonVersion,
  disabled,
  includeStoredVersions = false,
  projectName,
}) => {
  const { data: { addons = [] } = {}, isLoading, isError } = useListAddonsQuery({})
  const { data: { versions: storedVersions = [] } = {} } = useGetAddonSettingsVersionsQuery(
    { addonName, projectName },
    { skip: !includeStoredVersions || !addonName },
  )

  const versions = useMemo(() => {
    if (isLoading || isError) return []

    const addon = addons.find((i) => i.name === addonName)
    if (!addon) {
      toast.error(`Addon ${addonName} not found`)
      return []
    }

    const installed = Object.keys(addon.versions)
    const notInstalled = includeStoredVersions
      ? storedVersions.filter((version) => !installed.includes(version))
      : []

    // keep the selected version listed even if it is neither installed nor stored
    if (addonVersion && !installed.includes(addonVersion) && !notInstalled.includes(addonVersion)) {
      notInstalled.push(addonVersion)
    }

    const result = [...installed, ...notInstalled]
      .sort((a, b) => -1 * compareBuild(coerce(a) ?? a, coerce(b) ?? b))
      .map((version) => ({
        value: version,
        label: installed.includes(version)
          ? `${addon.title} ${version}`
          : `${addon.title} ${version} (not installed)`,
      }))

    return result
  }, [addons, isLoading, isError, addonName, addonVersion, includeStoredVersions, storedVersions])

  return (
    <Dropdown
      value={addonVersion ? [addonVersion] : null}
      options={versions}
      onChange={(e) => setAddonVersion(e[0])}
      placeholder="Select addon version"
      style={{ flexGrow: 1, minWidth: '300px' }}
      disabled={disabled}
    />
  )
}

export default AddonDropdown
