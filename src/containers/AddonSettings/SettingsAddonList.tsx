import { useMemo, useEffect, useState, FC } from 'react'
import { Icon, Section, TablePanel } from '@ynput/ayon-react-components'

import { DataTable } from 'primereact/datatable'
import { Column } from 'primereact/column'

import { useGetAddonSettingsListQuery } from '@queries/addonSettings'
import clsx from 'clsx'
import useTableLoadingData from '@hooks/useTableLoadingData'
import { useURIContext } from '@shared/context'
import { AddonSettingsItemModel } from '@shared/api'
import { EmptyPlaceholder } from '@shared/components'

interface Addon extends AddonSettingsItemModel {
  key?: string
  variant: 'production' | 'staging'
}

interface AddonFocusEvent {
  addonName: string
  addonVersion: string
  siteId?: string
  path?: string[]
}

interface SettingsAddonListProps {
  selectedAddons: Addon[]
  setSelectedAddons: (addons: Addon[]) => void
  setBundleName?: (name: string | null) => void
  onContextMenu?: (event: any) => void
  variant?: 'production' | 'staging'
  bundleName?: string | null
  projectBundleName?: string | null
  siteSettings?: boolean
  onAddonFocus?: (event: AddonFocusEvent) => void
  // a setting to show that may belong to an addon that is not selected yet; a new object asks again
  focusRequest?: AddonFocusEvent | null
  changedAddonKeys?: string[] | null
  projectName?: string
  siteId?: string
}

const SettingsAddonList: FC<SettingsAddonListProps> = ({
  selectedAddons,
  setSelectedAddons,
  setBundleName,
  onContextMenu,
  variant = 'production',
  bundleName = null,
  projectBundleName = null,
  siteSettings = false,
  onAddonFocus = () => {},
  focusRequest = null,
  changedAddonKeys = null,
  projectName,
  siteId,
}) => {
  const { data, isLoading, isError } = useGetAddonSettingsListQuery({
    projectName,
    siteId,
    variant,
    bundleName,
    projectBundleName,
  })

  const [preferredSelection, setPreferredSelection] = useState<Addon[]>([])

  // Filter addons by variant
  // add 'version' property to each addon
  const addons = useMemo(() => {
    if (isLoading) return []
    let result: Addon[] = []
    for (const addon of data?.addons || []) {
      if (siteSettings) {
        if (!projectName && !addon.hasSiteSettings)
          // global site overrides
          continue
        if (projectName && !addon.hasProjectSiteSettings)
          // project site overrides
          continue
      } else if (projectName && !addon.hasProjectSettings && !addon.isBroken) continue
      else if (!addon.hasSettings && !addon.isBroken) continue

      const addonKey = `${addon.name}|${addon.version}|${variant}|${siteId || '_'}|${
        projectName || '_'
      }`

      result.push({
        ...addon,
        key: addonKey,
        variant,
      })
    }

    // sort by addon title
    result.sort((a, b) => a.title.localeCompare(b.title))

    return result
  }, [data, variant, siteSettings])

  useEffect(() => {
    // Maintain selection when addons are changed due to variant change
    const newSelection: Addon[] = []
    for (const addon of addons) {
      if (selectedAddons.find((a) => a.name === addon.name)) {
        newSelection.push(addon)
      } else if (preferredSelection.find((a) => a.name === addon.name)) {
        newSelection.push(addon)
      }
    }
    console.log('Updated selected addons:', newSelection)
    setSelectedAddons(newSelection)
  }, [addons, preferredSelection])

  useEffect(() => {
    if (!setBundleName) return
    setBundleName(data?.bundleName || null)
  }, [data?.bundleName])

  const { uriType, settings } = useURIContext()

  useEffect(() => {
    // check uri is valid and type settings, settings object is valid
    if (uriType !== 'settings' || !settings || selectedAddons.length) return
    const { addonName, addonVersion, site, settingsPath } = settings

    if (addonName) {
      const addon = addons.find(
        (a) => a.name === addonName && (addonVersion ? a.version === addonVersion : true),
      )
      if (addon) {
        setSelectedAddons([addon])
        onAddonFocus({
          addonName,
          addonVersion: addon.version,
          siteId: site,
          path: settingsPath,
        })
      }
    }
  }, [uriType, settings, addons, selectedAddons, setSelectedAddons, onAddonFocus])

  useEffect(() => {
    if (!focusRequest) return
    const addon = addons.find(
      (a) => a.name === focusRequest.addonName && a.version === focusRequest.addonVersion,
    )
    if (!addon) return
    // keep what is open: the addon is added next to it
    if (!selectedAddons.some((a) => a.name === addon.name)) {
      setSelectedAddons([...selectedAddons, addon])
    }
    onAddonFocus(focusRequest)
    // only a new request acts: selecting addons by hand must not bring it back
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest])

  const onSelectionChange = (e: any) => {
    // if e.value is an array [], just set the selection

    if (Array.isArray(e.value) && e.value?.length) {
      setPreferredSelection(e.value)
      setSelectedAddons(e.value)
      return
    }

    if (e.value?.name) {
      const index = selectedAddons.findIndex((a) => a.name === e.value.name)
      if (index > -1) return
      setSelectedAddons([e.value])
    }
  }

  const rowDataClassNameFormatter = (rowData: Addon) => {
    return clsx({
      changed: changedAddonKeys && rowData.key && changedAddonKeys.includes(rowData.key),
      'broken-addon-row': rowData.isBroken,
      'changed-site': rowData.hasProjectSiteOverrides,
      'changed-project': rowData.hasProjectOverrides,
      'changed-studio': rowData.hasStudioOverrides,
      loading: isLoading,
    })
  }

  let tableData = useTableLoadingData(addons, isLoading, 40)

  if (isError) tableData = []

  const formatVersion = (rowData: Addon) => {
    let v = rowData.version
    if ((data?.inheritedAddons || []).includes(rowData.name)) v = `${v} (Inherited)`
    return v
  }

  const formatTitle = (rowData: Addon) => {
    if (!rowData.isBroken) return rowData.title
    return (
      <span
        style={{ display: 'flex', alignItems: 'center', gap: 4 }}
        data-tooltip={rowData.reason?.error || 'Settings could not be loaded'}
      >
        <Icon icon="error" style={{ color: 'var(--md-sys-color-error)', fontSize: 18 }} />
        {rowData.title}
      </span>
    )
  }

  return (
    <Section>
      <TablePanel>
        {tableData.length ? (
          <DataTable
            value={tableData}
            selectionMode="multiple"
            scrollable={true}
            scrollHeight="flex"
            selection={selectedAddons}
            onSelectionChange={onSelectionChange}
            onContextMenu={onContextMenu}
            className={clsx('addon-list-table', { loading: isLoading })}
            rowClassName={rowDataClassNameFormatter}
          >
            <Column field="title" header="Addon" body={formatTitle} />
            <Column
              field="version"
              header="Version"
              style={{ maxWidth: 110 }}
              body={formatVersion}
            />
          </DataTable>
        ) : (
          <EmptyPlaceholder
            className="compact"
            icon={isError ? 'warning' : 'extension_off'}
            message={isError ? `No bundle set to ${variant}` : 'No addons found'}
          />
        )}
      </TablePanel>
    </Section>
  )
}

export default SettingsAddonList
