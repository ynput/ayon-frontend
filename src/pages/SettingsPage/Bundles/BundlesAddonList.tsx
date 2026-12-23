import React, { useMemo } from 'react'
import { useListBundlesQuery } from '@shared/api'
import { DataTable, DataTableSortEvent } from 'primereact/datatable'
import { Column } from 'primereact/column'
import compareBuild from 'semver/functions/compare-build'
import coerce from 'semver/functions/coerce'
import { Icon, InputSwitch, InputText, VersionSelect } from '@ynput/ayon-react-components'
import { FilePath, LatestIcon } from './Bundles.styled'
import { useCreateContextMenu } from '@shared/containers/ContextMenu'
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
  style?: React.CSSProperties
  diffAddonVersions?: string[]
  isDev?: boolean
  onDevChange?: (addonNames: string[], payload: { value: any; key: 'enabled' | 'path' }) => void
  onAddonAutoUpdate?: (addonNames: string[], version: string | null) => void
  handleSort?: (e: DataTableSortEvent) => void
  sortField?: string | null
  sortOrder?: 0 | 1 | -1 | null | undefined
}

const StyledDataTable = styled(DataTable as unknown as React.FC<any>)`
  height: auto !important;
  max-height: 100%;
  tr {
    display: flex;
    flex-wrap: nowrap;
    width: 100%;

    th,
    td {
      &:first-child {
        flex: 1;
      }
    }

    th,
    td {
      display: flex;
      align-items: center;
    }

    .version-column {
      width: 200px;
    }

    .path-column {
      flex: 1;
    }
  }
`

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

const BundlesAddonList = React.forwardRef<any, BundlesAddonListProps>(
  (
    {
      formData,
      setFormData,
      readOnly,
      selected = [],
      setSelected,
      style,
      diffAddonVersions,
      isDev,
      onDevChange,
      onAddonAutoUpdate,
      sortOrder,
      sortField,
      handleSort,
    },
    ref,
  ) => {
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

    const createContextItems = (selected: any) => {
      let items = [
        {
          label: 'View in market',
          icon: 'store',
          command: () => navigate(`/market/?selected=${selected.name}`),
        },
      ]

      return items
    }

    const [ctxMenuShow] = useCreateContextMenu([])

    const handleContextClick = (e: any) => {
      let contextSelection: any = []
      // is new click not in original selection?
      if ((selected as any)?.name !== e.data.name) {
        // then update selection to new click
        setSelected(e.data)
        contextSelection = e.data
      } else {
        contextSelection = selected
      }

      ctxMenuShow(e.originalEvent, createContextItems(contextSelection))
    }

    const filteredCount = allAddons.length - addons.length

    return (
      <>
        <StyledDataTable
          value={addonsTable}
          scrollable
          scrollHeight="flex"
          selectionMode="multiple"
          responsive="true"
          dataKey="name"
          selection={selected}
          onSelectionChange={(e: any) => setSelected(e.value)}
          onContextMenu={handleContextClick}
          tableStyle={{ ...style }}
          className="addons-table"
          rowClassName={(rowData: any) =>
            diffAddonVersions?.includes(rowData.name) && 'diff-version'
          }
          ref={ref}
          {...(handleSort && {
            onSort: (e: DataTableSortEvent) => handleSort(e),
            sortField: sortField,
            sortOrder: sortOrder,
          })}
        >
          <Column
            header="Title"
            field="title"
            pt={{
              root: {
                style: {
                  height: 38,
                  maxWidth: isDev ? 250 : 'unset',
                },
              },
            }}
            sortable
          />
          <Column
            sortable
            field="version"
            header="Version"
            className="version-column"
            body={(addon: any) => {
              const isPipeline = addon.addonType === 'pipeline'
              const currentVersion = addon.version
              const productionVersion = currentProductionAddons?.[addon.name]
              const allVersions = addon.versions
              const sortedVersions = Object.keys(allVersions).sort((a, b) => {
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
                if (formData.isProject && !addon.versions[version].projectCanOverrideAddonVersion)
                  continue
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
            }}
          />
          {isDev && (
            <Column
              field="path"
              header="Addon directory"
              className="path-column"
              body={(addon) => {
                if (addon.isFooter) return null

                return (
                  // the switch's label isn't "clickable" to PrimeReact, so it would reset the selection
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
                        onDevChange &&
                        onDevChange([addon.name], { value: e.target.value, key: 'path' })
                      }
                      disabled={!addon.dev?.enabled}
                    />
                  </FilePath>
                )
              }}
            />
          )}
        </StyledDataTable>
        {filteredCount > 0 && (
          <Styled.SearchHintText>
            <span>
              <strong>{filteredCount}</strong> addon
              {filteredCount !== 1 ? 's' : ''} filtered out,
            </span>
            <Styled.SearchHintLink onClick={resetSearch}>
              remove search filter
            </Styled.SearchHintLink>
          </Styled.SearchHintText>
        )}
      </>
    )
  },
)

// displayName
BundlesAddonList.displayName = 'BundlesAddonList'

export default BundlesAddonList
