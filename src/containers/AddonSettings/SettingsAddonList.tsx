import { useMemo, useEffect, useState, FC } from 'react'
import { Icon, Section, TablePanel } from '@ynput/ayon-react-components'

import { useGetAddonSettingsListQuery } from '@queries/addonSettings'
import clsx from 'clsx'
import { useURIContext } from '@shared/context'
import { AddonSettingsItemModel } from '@shared/api'
import { EmptyPlaceholder } from '@shared/components'
import { RecordsTable, type RecordsTableProps } from '@shared/containers'
import type { ContextMenuItemType } from '@shared/containers/ContextMenu'
import { getRequestErrorString } from '@shared/util'

export interface Addon extends AddonSettingsItemModel {
  key: string
  // `production`, `staging` or the name of a dev bundle
  variant: string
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
  getMenuItems?: (addon: Addon) => ContextMenuItemType[]
  variant?: string
  bundleName?: string | null
  projectBundleName?: string | null
  siteSettings?: boolean
  onAddonFocus?: (event: AddonFocusEvent) => void
  changedAddonKeys?: string[] | null
  projectName?: string
  siteId?: string
}

const SettingsAddonList: FC<SettingsAddonListProps> = ({
  selectedAddons,
  setSelectedAddons,
  setBundleName,
  getMenuItems,
  variant = 'production',
  bundleName = null,
  projectBundleName = null,
  siteSettings = false,
  onAddonFocus = () => {},
  changedAddonKeys = null,
  projectName,
  siteId,
}) => {
  const { data, isLoading, isError, error } = useGetAddonSettingsListQuery({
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
    const result: Addon[] = []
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

  const onSelectionChange = (keys: string[]) => {
    // in the order they were selected in
    const selection = keys.flatMap((key) => addons.find((addon) => addon.key === key) || [])
    // the last selected addon stays selected
    if (!selection.length) return
    setPreferredSelection(selection)
    setSelectedAddons(selection)
  }

  const getRowClassName = (addon: Addon) =>
    clsx({
      changed: changedAddonKeys?.includes(addon.key),
      'broken-addon-row': addon.isBroken,
      'changed-project': addon.hasProjectOverrides,
      'changed-studio': addon.hasStudioOverrides,
    })

  // the server answers "Bundle not found" when no bundle is set to the variant
  // (dev bundles come in as the variant and keep the server's message)
  const errorMessage =
    !bundleName &&
    ['production', 'staging'].includes(variant) &&
    (error as { status?: unknown })?.status === 404 &&
    getRequestErrorString(error) === 'Bundle not found'
      ? `No bundle set to ${variant}`
      : getRequestErrorString(error) || 'Unable to load addons'

  const inheritedAddons = data?.inheritedAddons
  const columns = useMemo<RecordsTableProps<Addon>['columns']>(
    () => [
      {
        id: 'title',
        header: 'Addon',
        accessorKey: 'title',
        size: 150,
        meta: { listTableGrow: true },
        cell: ({ row: { original: addon } }) =>
          addon.isBroken ? (
            <>
              <Icon icon="error" style={{ color: 'var(--md-sys-color-error)', fontSize: 18 }} />
              <span
                className="ellipsis"
                data-tooltip={addon.reason?.error || 'Settings could not be loaded'}
              >
                {addon.title}
              </span>
            </>
          ) : (
            addon.title
          ),
      },
      {
        id: 'version',
        header: 'Version',
        accessorFn: ({ name, version }) =>
          inheritedAddons?.includes(name) ? `${version} (Inherited)` : version,
        size: inheritedAddons?.length ? 130 : 92,
      },
    ],
    [inheritedAddons],
  )

  return (
    <Section>
      <TablePanel>
        {!isError && (isLoading || addons.length) ? (
          <RecordsTable
            ariaLabel="Addons"
            data={addons}
            columns={columns}
            getRowId={(addon) => addon.key}
            isLoading={isLoading}
            loadingRows={40}
            multiSelection
            selectedRows={selectedAddons.map((addon) => addon.key)}
            onSelectedRowsChange={onSelectionChange}
            getRowClassName={getRowClassName}
            selectOnContextMenu={false}
            rowContextMenuBuilders={getMenuItems && [(_e, { row }) => getMenuItems(row.original)]}
          />
        ) : (
          <EmptyPlaceholder
            className="compact"
            icon={isError ? 'warning' : 'extension_off'}
            message={isError ? errorMessage : 'No addons found'}
          />
        )}
      </TablePanel>
    </Section>
  )
}

export default SettingsAddonList
