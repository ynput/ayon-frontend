import { FC, useCallback, useMemo, useState } from 'react'
import { RowSelectionState } from '@tanstack/react-table'
import { Badge, BadgeWrapper, buildShowArchivedMenuItem, MenuItemType } from '@shared/components'
import SimpleTable, {
  Container,
  SimpleTableProvider,
  SimpleTableRow,
  SimpleTableRowContextMenuBuilder,
} from '@shared/containers/SimpleTable'
import BundlesTableHeader from './BundlesTableHeader'
import {
  BundleMenuAction,
  BundleRowData,
  BundleStatus,
  useBundleMenuItems,
} from './useBundleMenuItems'

interface BundlesTableProps {
  bundleList: BundleRowData[]
  selectedBundles: string[]
  onBundleSelect: (names: string[]) => void
  isLoading: boolean
  errorMessage?: string
  developerMode?: boolean
  onNewBundle: () => void
  onDuplicate: (name: string) => void
  onCopySettings: (bundle: BundleRowData) => void
  toggleBundleStatus: (status: BundleStatus, name: string) => void
  showArchived: boolean
  setShowArchived: (value: boolean) => void
  showProject: boolean
  setShowProject: (value: boolean) => void
}

const BundleTags: FC<{ bundle: BundleRowData }> = ({ bundle }) => (
  <BadgeWrapper style={{ marginLeft: 0, paddingRight: 4 }}>
    {bundle.isProduction && <Badge data-testid={`${bundle.name}-production`} label="Production" />}
    {bundle.isStaging && <Badge data-testid={`${bundle.name}-staging`} label="Staging" />}
    {bundle.isDev && (
      <Badge
        color="developer"
        data-testid={`${bundle.name}-dev`}
        label={`Dev${bundle.activeUser ? ` (${bundle.activeUser})` : ''}`}
      />
    )}
    {bundle.isProject && <Badge data-testid={`${bundle.name}-prj`} label="Project" />}
  </BadgeWrapper>
)

const toContextItem = ({ run, ...action }: BundleMenuAction) => ({ ...action, command: run })
const toMenuItem = ({ run, ...action }: BundleMenuAction): MenuItemType => ({
  ...action,
  onClick: run,
})

const BundlesTable: FC<BundlesTableProps> = ({
  bundleList,
  selectedBundles,
  onBundleSelect,
  isLoading,
  errorMessage,
  developerMode,
  onNewBundle,
  onDuplicate,
  onCopySettings,
  toggleBundleStatus,
  showArchived,
  setShowArchived,
  showProject,
  setShowProject,
}) => {
  const [search, setSearch] = useState<string | undefined>()

  const { buildActions } = useBundleMenuItems({
    bundleList,
    developerMode,
    onSelect: onBundleSelect,
    onDuplicate,
    onCopySettings,
    toggleBundleStatus,
  })

  // archived bundles at the bottom
  const tableData = useMemo<SimpleTableRow[]>(() => {
    const sorted = [
      ...bundleList.filter((b) => !b.isArchived),
      ...bundleList.filter((b) => b.isArchived),
    ]
    return sorted.map((bundle) => ({
      id: bundle.name,
      name: bundle.name,
      label: bundle.name,
      subRows: [],
      data: { id: bundle.name, name: bundle.name },
      inactive: bundle.isArchived,
      badge: bundle.isArchived ? '(archived)' : undefined,
      endContent: <BundleTags bundle={bundle} />,
    }))
  }, [bundleList])

  const rowSelection = useMemo<RowSelectionState>(
    () => Object.fromEntries(selectedBundles.map((name) => [name, true])),
    [selectedBundles],
  )

  const handleRowSelectionChange = useCallback(
    (selection: RowSelectionState) =>
      onBundleSelect(Object.keys(selection).filter((id) => selection[id])),
    [onBundleSelect],
  )

  const rowContextMenuBuilders = useMemo<SimpleTableRowContextMenuBuilder[]>(
    () => [
      (e, { selectedRows }) =>
        buildActions(selectedRows, { forceDelete: e.metaKey || e.ctrlKey }).map(toContextItem),
    ],
    [buildActions],
  )

  // the header menu mirrors the right click menu for the current selection
  const selectionActions = buildActions(selectedBundles).map(toMenuItem)
  const menuItems: MenuItemType[] = [
    { id: 'new-bundle', label: 'Add bundle', icon: 'add', shortcut: 'N', onClick: onNewBundle },
    ...(selectionActions.length ? [{ id: 'divider' }, ...selectionActions] : []),
    { id: 'divider' },
    buildShowArchivedMenuItem({ showArchived, onToggle: setShowArchived }),
    {
      id: 'show-project',
      label: 'Show project bundles',
      icon: 'folder_special',
      onClick: () => setShowProject(!showProject),
      selected: showProject,
      active: showProject,
    },
  ]

  return (
    <SimpleTableProvider
      rowSelection={rowSelection}
      onRowSelectionChange={handleRowSelectionChange}
    >
      <Container>
        <BundlesTableHeader
          title="Bundles"
          search={search}
          onSearch={setSearch}
          menuItems={menuItems}
        />
        <SimpleTable
          data={tableData}
          isLoading={isLoading}
          error={errorMessage ? `Error: ${errorMessage}` : undefined}
          globalFilter={search}
          isMultiSelect
          enableClickToDeselect={false}
          enableNonFolderIndent={false}
          rowContextMenuBuilders={rowContextMenuBuilders}
        />
      </Container>
    </SimpleTableProvider>
  )
}

export default BundlesTable
