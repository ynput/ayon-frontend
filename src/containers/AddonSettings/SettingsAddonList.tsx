import { useMemo, useEffect, useState, FC } from 'react'
import { useGetAddonSettingsListQuery } from '@queries/addonSettings'
import clsx from 'clsx'
import { useURIContext } from '@shared/context'
import { AddonSettingsItemModel } from '@shared/api'
import { EmptyPlaceholder } from '@shared/components'
import { TableListHeader } from '@shared/components/TableListHeader'
import SimpleTable, {
  Container,
  SimpleTableCellTemplate,
  SimpleTableProvider,
  type SimpleTableRow,
} from '@shared/containers/SimpleTable'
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

  const [search, setSearch] = useState<string>()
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
  const tableData = useMemo(
    () =>
      addons.map(
        (addon): SimpleTableRow => ({
          id: addon.key,
          name: addon.name,
          label: addon.title,
          icon: addon.isBroken ? 'error' : undefined,
          iconColor: addon.isBroken ? 'var(--md-sys-color-error)' : undefined,
          badge: inheritedAddons?.includes(addon.name)
            ? `${addon.version} (Inherited)`
            : addon.version,
          subRows: [],
          data: { id: addon.key },
        }),
      ),
    [addons, inheritedAddons],
  )

  const getAddon = (key: string) => addons.find((addon) => addon.key === key)

  return (
    <SimpleTableProvider
      rowSelection={Object.fromEntries(selectedAddons.map((addon) => [addon.key, true]))}
      onRowSelectionChange={(rows) => onSelectionChange(Object.keys(rows))}
    >
      <Container>
        <TableListHeader
          title="Addons"
          searchLabel="Search addons"
          search={search}
          onSearch={setSearch}
        />
        {isError ? (
          <EmptyPlaceholder className="compact" icon="warning" message={errorMessage} />
        ) : (
          <SimpleTable
            ariaLabel="Addons"
            data={tableData}
            isLoading={isLoading}
            globalFilter={search}
            enableClickToDeselect={false}
            emptyMessage="No addons found"
            emptyIcon="extension_off"
            rowContextMenuBuilders={[
              (_e, { rowId }) => {
                const addon = getAddon(rowId)
                return addon && getMenuItems?.(addon)
              },
            ]}
          >
            {(props, row) => {
              const addon = getAddon(row.id)
              return (
                <SimpleTableCellTemplate
                  {...props}
                  className={clsx(props.className, addon && getRowClassName(addon))}
                  data-tooltip={
                    addon?.isBroken
                      ? addon.reason?.error || 'Settings could not be loaded'
                      : undefined
                  }
                />
              )
            }}
          </SimpleTable>
        )}
      </Container>
    </SimpleTableProvider>
  )
}

export default SettingsAddonList
