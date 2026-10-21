import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CellContext, ColumnDef, createColumnHelper } from '@tanstack/react-table'
import { ListTable, type ListTableRowContextMenuBuilder } from '@shared/containers/ListTable'
import { useAddonSearchContext } from '@pages/SettingsPage/Bundles/context/addon-search'
import { AddonSearchInput } from './AddonSearchInput'
import * as Styled from './BundleForm.styled'
import type { Addon } from './types'

type Bundle = {
  name: string
  installerVersion?: string
  addons: Record<string, string | null>
}

type BundleCompareProps = {
  bundles?: Bundle[]
  addons: Addon[]
}

type CompareRow = {
  id: string
  title: string
  // version per bundle name, missing when the addon is not in that bundle
  versions: Record<string, string | null | undefined>
  differs: boolean
  isInstaller?: boolean
}

const INSTALLER_ROW_ID = '__installer__'

const columnHelper = createColumnHelper<CompareRow>()

// ListTable sizes columns with css variables named after the column id,
// so bundle names (dots) can't be used as ids
const bundleColumnId = (index: number) => `bundle_${index}`

// stable cell component, see BundleAddonsTableContext for why
const CompareVersionCell = ({ getValue, row }: CellContext<CompareRow, any>) => {
  const version = getValue() as string | null | undefined
  return (
    <Styled.CompareVersion $differs={row.original.differs} $missing={!version}>
      {version || 'NONE'}
    </Styled.CompareVersion>
  )
}

const BundleCompare: React.FC<BundleCompareProps> = ({ bundles = [], addons }) => {
  const navigate = useNavigate()
  const { resetSearch, search } = useAddonSearchContext()
  const [selected, setSelected] = useState<string[]>([])

  const rows = useMemo<CompareRow[]>(() => {
    const toRow = (
      id: string,
      title: string,
      getVersion: (bundle: Bundle) => string | null | undefined,
      isInstaller?: boolean,
    ): CompareRow => {
      const versions = Object.fromEntries(bundles.map((b) => [b.name, getVersion(b)]))
      const values = Object.values(versions).map((v) => v || null)
      return {
        id,
        title,
        versions,
        differs: values.some((v) => v !== values[0]),
        isInstaller,
      }
    }

    const addonRows = addons
      // only addons that are in at least one of the compared bundles
      .filter((addon) => bundles.some((b) => b.addons?.[addon.name]))
      .map((addon) => toRow(addon.name, addon.title || addon.name, (b) => b.addons?.[addon.name]))
      .sort((a, b) => a.title.localeCompare(b.title))

    const installerRow = toRow(INSTALLER_ROW_ID, 'Installer', (b) => b.installerVersion, true)
    return search ? addonRows : [installerRow, ...addonRows]
  }, [bundles, addons, search])

  const columns = useMemo<ColumnDef<CompareRow, any>[]>(
    () => [
      columnHelper.accessor('title', { id: 'title', header: 'Addon', size: 180 }),
      ...bundles.map((bundle, index) =>
        columnHelper.accessor((row) => row.versions[bundle.name], {
          id: bundleColumnId(index),
          header: bundle.name,
          size: 220,
          enableSorting: false,
          meta: { listTableCustomCell: true },
          cell: CompareVersionCell,
        }),
      ),
    ],
    [bundles],
  )

  const columnVisibility = useMemo(
    () => ({
      title: true,
      ...Object.fromEntries(bundles.map((_b, index) => [bundleColumnId(index), true])),
    }),
    [bundles],
  )

  const rowContextMenuBuilders = useMemo<ListTableRowContextMenuBuilder<CompareRow>[]>(
    () => [
      (_e, { row }) =>
        row.original.isInstaller
          ? undefined
          : {
              label: 'View in Market',
              icon: 'store',
              command: () => navigate(`/market/?selected=${row.original.id}`),
            },
    ],
    [navigate],
  )

  const differCount = rows.filter((row) => row.differs).length

  return (
    <Styled.AddonsPanel>
      <Styled.AddonsHeader>
        <Styled.AddonsTitle>
          Compare bundles
          {differCount > 0 && (
            <Styled.CompareSummary>
              {differCount} difference{differCount !== 1 ? 's' : ''}
            </Styled.CompareSummary>
          )}
        </Styled.AddonsTitle>
        <AddonSearchInput />
      </Styled.AddonsHeader>
      <Styled.AddonsList>
        <Styled.AddonsTableWrapper>
          <ListTable<CompareRow>
            data={rows}
            columns={columns}
            getRowId={(row) => row.id}
            selectedRows={selected}
            onSelectedRowsChange={setSelected}
            multiSelection
            rowContextMenuBuilders={rowContextMenuBuilders}
            onUpdateRow={() => {}}
            editable={false}
            enableExpanding={false}
            defaultColumnVisibility={columnVisibility}
            enableColumnResizing
          />
          {search && (
            <Styled.SearchHintText>
              <span>Showing addons matching the search,</span>
              <Styled.SearchHintLink onClick={resetSearch}>
                remove search filter
              </Styled.SearchHintLink>
            </Styled.SearchHintText>
          )}
        </Styled.AddonsTableWrapper>
      </Styled.AddonsList>
    </Styled.AddonsPanel>
  )
}

export default BundleCompare
