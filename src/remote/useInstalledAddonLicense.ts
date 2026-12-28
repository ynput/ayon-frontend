// Whether the studio has a license for an addon that is installed but not in the bundle in use.
// Only the addon's own code checks its license, and the server serves the files of every installed
// version, so this loads the addon's `checkLicense` module from there and asks it.

import { useEffect, useState } from 'react'
import { loadRemote, registerRemotes } from '@module-federation/enhanced/runtime'
import { useGlobalContext } from '@shared/context'
import type { InfoResponseModel } from '@shared/api'

type CheckLicense = (context: { siteInfo: InfoResponseModel }) => boolean | Promise<boolean>

const loadCheckLicense = async (addon: string, version: string) => {
  // the addon isn't in the bundle, so RemoteModulesProvider didn't register its remote
  registerRemotes([
    {
      name: addon,
      alias: addon,
      entry: `/addons/${addon}/${version}/frontend/modules/${addon}/remoteEntry.js`,
      type: 'module',
    },
  ])
  const module = await loadRemote<{ default: CheckLicense }>(`${addon}/checkLicense`, {
    from: 'runtime',
  })
  return module?.default
}

// `isLicensed` stays undefined when the addon can't tell: versions without the module
export const useInstalledAddonLicense = (
  addon?: string,
  version?: string,
): { isLoading: boolean; isLicensed?: boolean } => {
  const { siteInfo } = useGlobalContext()
  const [result, setResult] = useState<{ key: string; isLicensed?: boolean }>()
  const key = addon && version ? `${addon} ${version}` : undefined

  useEffect(() => {
    if (!addon || !version || !key || !siteInfo) return
    let isCurrent = true
    loadCheckLicense(addon, version)
      .then((checkLicense) => checkLicense?.({ siteInfo }))
      .catch(() => undefined)
      .then((isLicensed) => {
        if (isCurrent) setResult({ key, isLicensed })
      })
    return () => {
      isCurrent = false
    }
  }, [addon, version, key, siteInfo])

  if (!key) return { isLoading: false }
  if (result?.key !== key) return { isLoading: true }
  return { isLoading: false, isLicensed: result.isLicensed }
}
