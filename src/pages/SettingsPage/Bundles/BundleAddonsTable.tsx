import React, { forwardRef, useCallback, useImperativeHandle, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { ColumnDef, createColumnHelper } from '@tanstack/react-table'
import { useListBundlesQuery } from '@shared/api'
import { ListTable, type ListTableRowContextMenuBuilder } from '@shared/containers/ListTable'
import { useAddonSearchContext } from '@pages/SettingsPage/Bundles/context/addon-search'
import { PathCell, VersionCell } from './BundleAddonsTableCells'
import {
  BundleAddonsTableContext,
  type AddonRow,
  type BundleAddonsTableContextValue,
} from './BundleAddonsTableContext'
import * as Styled from './BundleForm.styled'
import type { Addon } from './types'

type BundleFormData = {
  name?: string
  isProject?: boolean
  isDev?: boolean
  addons?: Record<string, string | null>
  addonDevelopment?: Record<string, { enabled?: boolean; path?: string }>
}

export type BundleAddonsTableRef = {
  getTable: () => HTMLElement | null
  scrollToAddon: (name: string) => void
}

type BundleAddonsTableProps = {
  formData: BundleFormData
  setFormData: React.Dispatch<React.SetStateAction<BundleFormData>>
  readOnly?: boolean
  selected?: Addon[]
  setSelected: (sel: Addon[]) => void
  isDev?: boolean
  onDevChange?: (addonNames: string[], payload: { value: any; key: 'enabled' | 'path' }) => void
  onAddonAutoUpdate?: (addon: string, version: string | null) => void
}

// ListTable columns are hidden unless listed here
const DEFAULT_COLUMN_VISIBILITY = { title: true, version: true, path: true }

// estimated row size used by the ListTable virtualizer
const ROW_SIZE = 44

const columnHelper = createColumnHelper<AddonRow>()

const BundleAddonsTable = forwardRef<BundleAddonsTableRef, BundleAddonsTableProps>(
  (
    {
      formData,
      setFormData,
      readOnly,
      selected = [],
      setSelected,
      isDev,
      onDevChange,
      onAddonAutoUpdate,
    },
    ref,
  ) => {
    const navigate = useNavigate()
    const containerRef = useRef<HTMLDivElement>(null)
    const { filteredAddons: addons, addons: allAddons, resetSearch } = useAddonSearchContext()

    // production bundle versions, shown for inherited project bundle addons
    const { data: { bundles = [] } = {} } = useListBundlesQuery({ archived: true }) as any
    const currentProductionAddons = useMemo(
      () => (bundles as any[]).find((b: any) => b.isProduction)?.addons || {},
      [bundles],
    )

    // a saved bundle only lists its own addons: no version means it's not in the bundle.
    // Project bundles also inherit the production versions. New bundles list every addon
    const isInBundle = useCallback(
      (name: string) =>
        !readOnly ||
        !!formData?.addons?.[name] ||
        (!!formData.isProject && !!currentProductionAddons[name]),
      [readOnly, formData, currentProductionAddons],
    )

    const rows = useMemo<AddonRow[]>(
      () =>
        (addons as Addon[])
          .filter((addon) => isInBundle(addon.name))
          .map((addon) => ({
            ...addon,
            title: addon.title || addon.name,
            version: formData?.addons?.[addon.name],
            dev: formData?.addonDevelopment?.[addon.name],
          }))
          .sort((a, b) => {
            // in edit mode for project bundles, sort by override permission first
            if (
              !readOnly &&
              formData.isProject &&
              a.projectCanOverrideAddonVersion !== b.projectCanOverrideAddonVersion
            ) {
              return a.projectCanOverrideAddonVersion ? -1 : 1
            }
            return a.title.localeCompare(b.title)
          }),
      [addons, formData, readOnly, isInBundle],
    )

    useImperativeHandle(
      ref,
      () => ({
        getTable: () => containerRef.current,
        scrollToAddon: (name: string) => {
          const scroller = containerRef.current?.firstElementChild as HTMLElement | null
          const index = rows.findIndex((row) => row.name === name)
          if (!scroller || index < 0) return
          scroller.scrollTop = index * ROW_SIZE - scroller.clientHeight / 2
        },
      }),
      [rows],
    )

    const selectedNames = useMemo(() => selected.map((addon) => addon.name), [selected])

    const handleSelectedRowsChange = useCallback(
      (names: string[]) => setSelected(rows.filter((row) => names.includes(row.name)) as Addon[]),
      [rows, setSelected],
    )

    const onSetVersion = useCallback(
      (addonName: string, version: string | null, isServer: boolean) => {
        // changing a selected addon sets the version on every selected addon
        const names =
          selectedNames.length > 1 && selectedNames.includes(addonName)
            ? selectedNames
            : [addonName]

        setFormData((prev) => {
          const nextAddons = { ...(prev.addons || {}) }
          for (const name of names) nextAddons[name] = version
          return { ...prev, addons: nextAddons }
        })

        // server addons are saved straight away on existing bundles
        if (readOnly && isServer && onAddonAutoUpdate) {
          onAddonAutoUpdate(addonName, version)
        }
      },
      [selectedNames, setFormData, readOnly, onAddonAutoUpdate],
    )

    // stable columns: the cells read everything that changes from context
    const columns = useMemo<ColumnDef<AddonRow, any>[]>(() => {
      const cols: ColumnDef<AddonRow, any>[] = [
        columnHelper.accessor('title', { id: 'title', header: 'Title', size: 180 }),
        columnHelper.accessor('version', {
          id: 'version',
          header: 'Version',
          size: 160,
          meta: { listTableCustomCell: true },
          cell: VersionCell,
        }),
      ]

      if (isDev) {
        cols.push(
          columnHelper.accessor((row) => row.dev?.path, {
            id: 'path',
            header: 'Addon directory',
            size: 300,
            enableSorting: false,
            meta: { listTableCustomCell: true },
            cell: PathCell,
          }),
        )
      }

      return cols
    }, [isDev])

    const cellContext = useMemo<BundleAddonsTableContextValue>(
      () => ({
        isProject: formData.isProject,
        readOnly,
        productionAddons: currentProductionAddons,
        selection: selected,
        addons: addons as Addon[],
        onSetVersion,
        onDevChange,
      }),
      [
        formData.isProject,
        readOnly,
        currentProductionAddons,
        selected,
        addons,
        onSetVersion,
        onDevChange,
      ],
    )

    const rowContextMenuBuilders = useMemo<ListTableRowContextMenuBuilder<AddonRow>[]>(
      () => [
        (_e, { row }) => ({
          label: 'View in Market',
          icon: 'store',
          command: () => navigate(`/market/?selected=${row.original.name}`),
        }),
      ],
      [navigate],
    )

    // addons hidden by the search, not the ones outside the bundle
    const filteredCount =
      (allAddons as Addon[]).filter((addon) => isInBundle(addon.name)).length - rows.length

    return (
      <Styled.AddonsTableWrapper ref={containerRef}>
        <BundleAddonsTableContext.Provider value={cellContext}>
          <ListTable<AddonRow>
            data={rows}
            columns={columns}
            getRowId={(row) => row.name}
            selectedRows={selectedNames}
            onSelectedRowsChange={handleSelectedRowsChange}
            multiSelection
            rowContextMenuBuilders={rowContextMenuBuilders}
            onUpdateRow={() => {}}
            editable={false}
            enableExpanding={false}
            defaultColumnVisibility={DEFAULT_COLUMN_VISIBILITY}
            enableSorting
            enableColumnResizing
          />
        </BundleAddonsTableContext.Provider>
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
      </Styled.AddonsTableWrapper>
    )
  },
)

BundleAddonsTable.displayName = 'BundleAddonsTable'

export default BundleAddonsTable
