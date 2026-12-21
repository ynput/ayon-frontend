import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'react-toastify'
import gte from 'semver/functions/gte'
import coerce from 'semver/functions/coerce'
import { usePowerpack } from '../powerpack/PowerpackContextInstance'
import { useRemoteModules } from '../remote-modules/RemoteModulesContextInstance'
import {
  TABLE_EXPORT_SEARCH_PARAM,
  TableExportContext,
  TableExportScope,
  TableExportSource,
} from './TableExportContextInstance'

const ADDON = 'powerpack'
const REMOTE = 'tableExport'
const MODULE = 'TableExportApp'
const PP_VERSION = '1.6.9'

// At the app root, inside the router. Pages register what their table exports, the
// toolbar and the context menu open the export, the Power Pack module renders the dialog.
export const TableExportProvider = ({ children }: { children: ReactNode }) => {
  const [source, setSource] = useState<TableExportSource | null>(null)
  const [, setSearchParams] = useSearchParams()
  const { powerLicense, isLoading: isCheckingLicense, setPowerpackDialog } = usePowerpack()
  const { modules } = useRemoteModules()
  // an export asked for while the license is still being checked opens once the check is done
  const [pendingScope, setPendingScope] = useState<TableExportScope | null>(null)

  const installedVersion = modules.find(
    (addon) => addon.addonName === ADDON && addon.modules[REMOTE]?.includes(MODULE),
  )
  const isInstalled = !!installedVersion
  const isAvailable = (!!powerLicense || isCheckingLicense) && isInstalled

  const registerSource = useCallback((next: TableExportSource) => {
    setSource(next)
    return () => setSource((current) => (current === next ? null : current))
  }, [])

  const openExport = useCallback(
    (scope: TableExportScope) => {
      if (isCheckingLicense) return setPendingScope(scope)
      if (!powerLicense) return setPowerpackDialog('tableExport')
      // a page can need a newer Power Pack than the first table export
      const minVersion = source?.minPowerpackVersion
      const isOutdated =
        !installedVersion ||
        (!!minVersion &&
          !gte(coerce(installedVersion.addonVersion) || '0.0.0', minVersion))
      if (isOutdated)
        return void toast.error(
          `Update to Power Pack ${minVersion || PP_VERSION} to export ${
            minVersion ? 'this table' : 'tables'
          }`,
        )
      setSearchParams((params) => {
        params.set(TABLE_EXPORT_SEARCH_PARAM, scope)
        return params
      })
    },
    [
      isCheckingLicense,
      powerLicense,
      installedVersion,
      source,
      setPowerpackDialog,
      setSearchParams,
    ],
  )

  useEffect(() => {
    if (!pendingScope || isCheckingLicense) return
    setPendingScope(null)
    openExport(pendingScope)
  }, [pendingScope, isCheckingLicense, openExport])

  const value = useMemo(
    () => ({ source, isAvailable, openExport, registerSource }),
    [source, isAvailable, openExport, registerSource],
  )

  return <TableExportContext.Provider value={value}>{children}</TableExportContext.Provider>
}
