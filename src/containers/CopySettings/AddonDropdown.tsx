import { useMemo } from 'react'
import { toast } from 'react-toastify'
import { Dropdown, Icon } from '@ynput/ayon-react-components'
import { useListAddonsQuery } from '@shared/api'
import { useGetAddonSettingsVersionsQuery } from '@queries/addonSettings'
import { getRequestErrorString } from '@shared/util'
import compareBuild from 'semver/functions/compare-build'
import coerce from 'semver/functions/coerce'

interface AddonDropdownProps {
  addonName: string
  addonVersion?: string | null
  setAddonVersion: (version: string) => void
  disabled?: boolean
  // also list versions that are not installed, but still have settings
  // stored in the database (used as a copy source)
  includeStoredVersions?: boolean
  projectName?: string | null
}

const AddonDropdown = ({
  addonName,
  addonVersion,
  setAddonVersion,
  disabled,
  includeStoredVersions = false,
  projectName,
}: AddonDropdownProps) => {
  const { data: { addons = [] } = {}, isLoading, isError } = useListAddonsQuery({})
  // currentData, not data: another project must not show the previous project's versions
  const { currentData: stored, error: storedError } = useGetAddonSettingsVersionsQuery(
    { addonName, projectName },
    { skip: !includeStoredVersions || !addonName },
  )

  // servers without the endpoint answer 404 or 405: only installed versions are listed there
  const isUnsupported =
    !!storedError &&
    'status' in storedError &&
    (storedError.status === 404 || storedError.status === 405)
  const showStoredError = !disabled && storedError && !isUnsupported

  const versions = useMemo(() => {
    if (isLoading || isError) return []

    const addon = addons.find((i) => i.name === addonName)
    if (!addon) {
      toast.error(`Addon ${addonName} not found`)
      return []
    }

    const installed = Object.keys(addon.versions)
    const notInstalled = includeStoredVersions
      ? (stored?.versions || []).filter((version: string) => !installed.includes(version))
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
  }, [addons, isLoading, isError, addonName, addonVersion, includeStoredVersions, stored])

  return (
    <>
      <Dropdown
        value={addonVersion ? [addonVersion] : null}
        options={versions}
        onChange={(e) => setAddonVersion(e[0])}
        placeholder="Select addon version"
        style={{ flexGrow: 1, minWidth: '300px' }}
        disabled={disabled}
      />
      {showStoredError && (
        <Icon
          icon="warning"
          data-tooltip={`Unable to load versions that are not installed: ${getRequestErrorString(
            storedError,
          )}`}
        />
      )}
    </>
  )
}

export default AddonDropdown
