import React, { useMemo } from 'react'
import { useListBundlesQuery } from '@shared/api'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import compareBuild from 'semver/functions/compare-build'
import coerce from 'semver/functions/coerce'
import { Icon, InputSwitch, InputText, VersionSelect } from '@ynput/ayon-react-components'
import { FilePath, LatestIcon } from './Bundles.styled'
import { RecordsTable } from '@shared/containers'
import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import type { Addon as SharedAddon } from './types'
import * as Styled from '@pages/SettingsPage/Bundles/BundleForm.styled.ts'
import { useAddonSearchContext } from '@pages/SettingsPage/Bundles/context/addon-search'

type VersionsMap = Record<string, { projectCanOverrideAddonVersion?: boolean }>

type Addon = {
  name: string
  title: string
  addonType: 'pipeline' | 'server' | string
  versions: VersionsMap
  projectCanOverrideAddonVersion?: boolean
}

type BundleFormData = {
  name?: string
  isProject?: boolean
  isDev?: boolean
  activeUser?: string | null
  addons?: Record<string, string | null>
  addonDevelopment?: Record<string, { enabled?: boolean; path?: string }>
}

type BundlesAddonListProps = {
  formData: BundleFormData
  setFormData: React.Dispatch<React.SetStateAction<BundleFormData>>
  readOnly?: boolean
  selected?: SharedAddon[] | any[]
  setSelected: (sel: any) => void
  diffAddonVersions?: string[]
  isDev?: boolean
  onDevChange?: (addonNames: string[], payload: { value: any; key: 'enabled' | 'path' }) => void
  onAddonAutoUpdate?: (addonNames: string[], version: string | null) => void
  // shared by the lists of a comparison, or the list keeps its own
  sorting?: SortingState
  onSortingChange?: (sorting: SortingState) => void
}

type AddonRow = Addon & { version?: string | null; dev?: { enabled?: boolean; path?: string } }

const StyledTable = styled(RecordsTable<AddonRow>)`
  .diff-version {
    color: var(--md-custom-color-warning);
  }
` as typeof RecordsTable<AddonRow>

const getAddonId = (addon: AddonRow) => addon.name

const AddonListItem: React.FC<{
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

const AddonItem: React.FC<{ currentVersion?: string | null; latestVersion?: string }> = ({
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

const BundlesAddonList: React.FC<BundlesAddonListProps> = ({
  formData,
  setFormData,
  readOnly,
  selected = [],
  setSelected,
  diffAddonVersions,
  isDev,
  onDevChange,
  onAddonAutoUpdate,
  sorting,
  onSortingChange,
}) => {
  const navigate = useNavigate()
  const { filteredAddons: addons, addons: allAddons, resetSearch } = useAddonSearchContext()

  // get production bundle, because
  let { data: { bundles = [] } = {} } = useListBundlesQuery({ archived: true }) as any
  const currentProductionAddons = useMemo(
    () => (bundles as any[]).find((b: any) => b.isProduction)?.addons || {},
    [bundles],
  )

  // every time readyState changes, refetch selected addons

  const getTargetAddons = (addonName: string): string[] => {
    const selectedArray = Array.isArray(selected) ? selected : [selected]
    const selectedNames = selectedArray.map((s: any) => s?.name)
    return selectedArray.length > 1 && selectedNames.includes(addonName)
      ? selectedNames
      : [addonName]
  }

  const onSetVersion = (addonName: string, version: string | null) => {
    // saved bundles only change server addons, the rest keep their version
    const versionsToSet = getTargetAddons(addonName).filter(
      (name) => !readOnly || allAddons.find((a) => a.name === name)?.addonType === 'server',
    )

    setFormData((prev) => {
      const newFormData: BundleFormData = { ...prev }
      const addons: Record<string, string | null> = { ...(newFormData.addons || {}) }

      for (const addon of versionsToSet) {
        addons[addon] = version
      }
      newFormData.addons = addons
      return newFormData
    })

    // saved bundles save the change right away
    if (readOnly && versionsToSet.length && onAddonAutoUpdate) {
      onAddonAutoUpdate(versionsToSet, version)
    }
  }

  const addonsTable = useMemo(() => {
    const tableData = (addons as Addon[])
      .map((addon) => ({
        ...addon,
        version: formData?.addons?.[addon.name], // || 'NONE',
        dev: formData?.addonDevelopment?.[addon.name] as { enabled?: boolean; path?: string },
      }))
      .sort((a, b) => {
        // In comparison mode (readOnly), always sort by title only to ensure alignment
        if (readOnly) {
          return a.title.localeCompare(b.title)
        }
        // In edit mode for project bundles, sort by override permission first
        if (
          formData.isProject &&
          a.projectCanOverrideAddonVersion !== b.projectCanOverrideAddonVersion
        ) {
          return a.projectCanOverrideAddonVersion ? -1 : 1
        }
        return a.title.localeCompare(b.title)
      })
    return tableData
  }, [addons, formData, readOnly])

  const filteredCount = allAddons.length - addons.length

  const renderVersion = (addon: AddonRow) => {
    const isPipeline = addon.addonType === 'pipeline'
    const currentVersion = addon.version
    const productionVersion = currentProductionAddons?.[addon.name]
    const sortedVersions = Object.keys(addon.versions).sort((a, b) => {
      const comparison = -1 * compareBuild(coerce(a) ?? a, coerce(b) ?? b)
      if (comparison === 0) {
        return b.localeCompare(a)
      }
      return comparison
    })
    const latestVersion = sortedVersions[0]

    // Display logic for project bundles

    if (formData.isProject) {
      // Inheriting from the studio bundle (undefined currentVersion or override is not possible)
      //
      // TODO: compare with staging version if we're showing a staging project bundle
      if (currentVersion === undefined || !addon.projectCanOverrideAddonVersion) {
        return (
          <span style={{ color: 'light-dark(var(--md-sys-color-outline), #666)' }}>
            <Icon icon="lock" />
            {productionVersion || 'NONE'}
            {!addon.projectCanOverrideAddonVersion && ' (cannot override)'}
          </span>
        )
      }

      // when currentVersion is set, show it in orange to indicate project override
      return (
        <span style={{ color: 'light-dark(var(--md-sys-color-warning), orange)' }}>
          {currentVersion || 'NONE'}
        </span>
      )
    }

    // Display logic for normal bundles

    if (readOnly && isPipeline)
      return <AddonItem latestVersion={latestVersion} currentVersion={currentVersion} />
    // get all selected versions
    const availableVersions = []
    for (const version of Object.keys(addon?.versions || [])) {
      // when we're editing a project bundle,
      // we only show versions that are allowed to be overridden
      if (formData.isProject && !addon.versions[version].projectCanOverrideAddonVersion) continue
      availableVersions.push(version)
    }

    return (
      <AddonListItem
        key={addon.name}
        version={addon.version}
        selection={selected}
        addons={addons}
        setVersion={(version) => onSetVersion(addon.name, version || null)}
        versions={availableVersions}
        isDev={isDev}
        addonName={addon.name}
        latestVersion={latestVersion}
      />
    )
  }

  const renderPath = (addon: AddonRow) => (
    // a click on the switch or the path must not reset the selection
    <FilePath onClick={(e) => e.stopPropagation()}>
      <InputSwitch
        checked={!!addon.dev?.enabled}
        onChange={() =>
          onDevChange &&
          onDevChange(getTargetAddons(addon.name), {
            value: !addon.dev?.enabled,
            key: 'enabled',
          })
        }
      />
      <InputText
        value={addon.dev?.path || ''}
        style={{ width: '100%' }}
        placeholder="/path/to/dev/addon/client"
        data-tooltip="Path to the client folder of the addon to run client side code live from source."
        onChange={(e) =>
          onDevChange && onDevChange([addon.name], { value: e.target.value, key: 'path' })
        }
        disabled={!addon.dev?.enabled}
      />
    </FilePath>
  )

  const columns: ColumnDef<AddonRow>[] = [
    {
      id: 'title',
      header: 'Title',
      accessorKey: 'title',
      size: isDev ? 180 : 250,
      meta: { listTableGrow: !isDev },
    },
    {
      id: 'version',
      header: 'Version',
      accessorKey: 'version',
      // compared lists share the sort: by version an addon would be on another row in each
      enableSorting: !onSortingChange,
      size: 216,
      minSize: 200, // the dropdown and the info icon
      cell: ({ row }) => renderVersion(row.original),
    },
  ]
  if (isDev)
    columns.push({
      id: 'path',
      header: 'Addon directory',
      size: 240,
      cell: ({ row }) => renderPath(row.original),
    })

  return (
    <>
      <StyledTable
        ariaLabel="Addons"
        data={addonsTable}
        columns={columns}
        getRowId={getAddonId}
        getRowClassName={(addon) =>
          diffAddonVersions?.includes(addon.name) ? 'diff-version' : undefined
        }
        // fits the version dropdowns
        rowHeight={38}
        enableSorting
        sorting={sorting}
        onSortingChange={onSortingChange}
        multiSelection
        selectedRows={selected.map((addon) => addon.name)}
        onSelectedRowsChange={(names) =>
          setSelected(allAddons.filter((addon) => names.includes(addon.name)))
        }
        // to the addon of a link (?addon=) or of an issue
        scrollToSelection
        rowContextMenuBuilders={[
          (_e, { row }) => ({
            label: 'View in market',
            icon: 'store',
            command: () => navigate(`/market/?selected=${row.original.name}`),
          }),
        ]}
      />
      {filteredCount > 0 && (
        <Styled.SearchHintText>
          <span>
            <strong>{filteredCount}</strong> addon
            {filteredCount !== 1 ? 's' : ''} filtered out,
          </span>
          <Styled.SearchHintLink onClick={resetSearch}>remove search filter</Styled.SearchHintLink>
        </Styled.SearchHintText>
      )}
    </>
  )
}

export default BundlesAddonList
