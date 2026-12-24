import { Badge, BadgeWrapper } from '@shared/components'
import { TableListHeader, type TableListHeaderItem } from '@shared/components/TableListHeader'
import SimpleTable, {
  Container,
  SimpleTableCellTemplate,
  SimpleTableProvider,
  type SimpleTableRow,
  type SimpleTableRowContextMenuBuilder,
} from '@shared/containers/SimpleTable'
import { useDeleteBundleMutation, useUpdateBundleMutation, type BundleModel } from '@shared/api'
import type { ContextMenuItemType } from '@shared/containers/ContextMenu'
import clsx from 'clsx'
import { useMemo, useState } from 'react'
import { confirmDelete } from '@shared/util'
import { toast } from 'react-toastify'
import { getPlatformShortcutKey, KeyMode } from '@shared/util/platform'

type BundleStatus = 'production' | 'staging' | 'dev'

const formatStatus = (bundle: BundleModel) => (
  <BadgeWrapper style={{ justifyContent: 'flex-start', marginLeft: 0, padding: 0 }}>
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

interface BundleListProps {
  selectedBundles?: string[]
  onBundleSelect: (bundleNames: string[]) => void
  bundleList: BundleModel[]
  isLoading?: boolean
  onDuplicate: (bundleName: string) => void
  onCopySettings: (bundle: BundleModel) => void
  toggleBundleStatus: (status: BundleStatus, bundleName: string) => void
  errorMessage?: string | false
  // the actions in the header of the list
  menuItems?: TableListHeaderItem[]
  developerMode?: boolean
}

const BundleList = ({
  selectedBundles = [],
  onBundleSelect,
  bundleList,
  isLoading,
  onDuplicate,
  onCopySettings,
  toggleBundleStatus,
  errorMessage,
  menuItems,
  developerMode,
}: BundleListProps) => {
  const [search, setSearch] = useState<string>()

  const prodBundleName = useMemo(() => bundleList.find((b) => b.isProduction)?.name, [bundleList])
  const stagingBundleName = useMemo(() => bundleList.find((b) => b.isStaging)?.name, [bundleList])
  const hasDevBundles = useMemo(() => bundleList.some((b) => b.isDev), [bundleList])

  const [updateBundle] = useUpdateBundleMutation()
  const [deleteBundle] = useDeleteBundleMutation()

  // sort bundleList so that isArchived is at the bottom
  const sortedBundleList = useMemo(() => {
    const archived = bundleList.filter((b) => b?.isArchived)
    const notArchived = bundleList.filter((b) => !b?.isArchived)
    return [...notArchived, ...archived].filter((b) => b !== undefined)
  }, [bundleList])

  const onArchive = async (bundles: BundleModel[] = [], isArchived = true) => {
    try {
      await Promise.all(
        bundles.map((bundle) => {
          // `patch` shows the change in the list right away (updateBundles.ts), it is not sent
          const patch = { ...bundle, isArchived }
          const args = { bundleName: bundle.name, bundlePatchModel: { isArchived }, patch }
          return updateBundle(args).unwrap()
        }),
      )

      toast.success(`Bundles ${isArchived ? 'archived' : 'un-archived'}`)
    } catch {
      toast.error('Error archiving bundles')
    }
  }

  const onDelete = async (selected: string[] = []) =>
    confirmDelete({
      label: `${selected.length} bundles`,
      accept: async () => {
        try {
          // delete all selected bundles
          await Promise.all(selected.map((name) => deleteBundle({ name }).unwrap()))

          // drop the deleted bundles from the selection
          onBundleSelect(selectedBundles.filter((name) => !selected.includes(name)))
        } catch {
          toast.error('Error deleting bundles')
        }
      },
    })

  const getBundleStatusItem = (
    status: BundleStatus,
    bundle: BundleModel,
    disabledExtra: boolean | undefined,
    multipleSelected: boolean,
  ): ContextMenuItemType => {
    const statusValues = {
      production: bundle.isProduction,
      staging: bundle.isStaging,
      dev: bundle.isDev,
    }
    const setLabel = 'Set ' + status
    const unsetLabel = 'Unset ' + status
    const isStatus = statusValues[status]
    const label = isStatus ? unsetLabel : setLabel
    const icon = isStatus ? 'remove' : 'add'
    const command = () => toggleBundleStatus(status, bundle.name)
    const disabled = multipleSelected || disabledExtra
    return { label, icon, command, disabled }
  }

  // a right-clicked bundle outside the selection is acted on alone, without selecting it
  const getMenuItems: SimpleTableRowContextMenuBuilder = (
    e,
    { row, selectedRows: newSelection },
  ) => {
    const multipleSelected = newSelection.length > 1

    const ctxMenuItems: ContextMenuItemType[] = []
    // active bundle is the bundle that is right clicked on
    // you can only set production, staging, dev status on one bundle at a time
    const activeBundle = bundleList.find((bundle) => bundle.name === row.id)
    if (!activeBundle) return []
    const { name: activeBundleName, isArchived, isProduction, isStaging, isDev } = activeBundle
    if (!isArchived) {
      // production
      ctxMenuItems.push(getBundleStatusItem('production', activeBundle, isDev, multipleSelected))
      // staging
      ctxMenuItems.push(getBundleStatusItem('staging', activeBundle, isDev, multipleSelected))
      // dev
      if (developerMode)
        ctxMenuItems.push(
          getBundleStatusItem('dev', activeBundle, isProduction || isStaging, multipleSelected),
        )
    }

    // duplicate and edit
    ctxMenuItems.push({
      label: 'Duplicate and edit',
      icon: 'edit_document',
      shortcut: getPlatformShortcutKey('D', [KeyMode.Shift]),
      command: () => onDuplicate(activeBundleName),
      disabled: multipleSelected,
    })

    const resolveCanCopySettings = () => {
      const devAvailable = hasDevBundles && developerMode
      // Check if the selected bundle has staging status and there is a production bundle available
      const noProd = isStaging && !prodBundleName && !devAvailable

      // Check if the selected bundle has production status and there is a staging bundle available
      const noStag = isProduction && !stagingBundleName && !devAvailable

      // bundle is not production or staging or dev
      const notActive = !isProduction && !isStaging && !isDev

      // it is both production and staging
      const isBoth = isProduction && isStaging

      return multipleSelected || noProd || noStag || notActive || isBoth
    }

    ctxMenuItems.push({
      label: 'Copy settings from...',
      icon: 'system_update_alt',
      command: () => onCopySettings(activeBundle),
      disabled: resolveCanCopySettings(),
    })

    const newSelectedBundles = bundleList.filter((b) => newSelection.includes(b.name))

    // count number of isArchived newSelectedBundles
    const numNotArchived = newSelectedBundles.filter((b) => !b.isArchived).length
    // set to archive if at least one is not archived
    const isArchiving = numNotArchived > 0

    // duplicate and edit
    ctxMenuItems.push({
      label: isArchiving ? 'Archive' : 'Unarchive',
      icon: isArchiving ? 'archive' : 'unarchive',
      command: () => onArchive(newSelectedBundles, isArchiving),
      disabled: isStaging || isProduction,
    })

    const metaKey = e.metaKey || e.ctrlKey

    // check all are archived
    const allArchived = newSelectedBundles.every((b) => b.isArchived)

    if (metaKey || isArchived) {
      // secret delete bundle
      ctxMenuItems.push({
        label: 'Delete',
        icon: 'delete',
        command: () => onDelete(newSelection),
        disabled: isStaging || isProduction || (!allArchived && !metaKey),
        danger: true,
      })
    }

    return ctxMenuItems
  }

  const tableData = useMemo(
    () =>
      sortedBundleList.map(
        (bundle): SimpleTableRow => ({
          id: bundle.name,
          name: bundle.name,
          label: bundle.isArchived ? `${bundle.name} (archived)` : bundle.name,
          endContent: formatStatus(bundle),
          subRows: [],
          data: { id: bundle.name, isArchived: bundle.isArchived },
        }),
      ),
    [sortedBundleList],
  )

  const handleSelectionChange = (names: string[]) => {
    // the last selected bundle stays selected
    if (names.length) onBundleSelect(names)
  }

  return (
    <SimpleTableProvider
      rowSelection={Object.fromEntries(selectedBundles.map((name) => [name, true]))}
      onRowSelectionChange={(rows) => handleSelectionChange(Object.keys(rows))}
    >
      <Container>
        <TableListHeader
          title="Bundles"
          menuItems={menuItems}
          searchLabel="Search bundles"
          search={search}
          onSearch={setSearch}
        />
        <SimpleTable
          ariaLabel="Bundles"
          data={tableData}
          isLoading={!!isLoading}
          error={errorMessage || undefined}
          globalFilter={search}
          enableClickToDeselect={false}
          emptyMessage="No bundles found"
          emptyIcon="deployed_code"
          rowContextMenuBuilders={[getMenuItems]}
        >
          {(props, row) => (
            <SimpleTableCellTemplate
              {...props}
              className={clsx(props.className, { inactive: row.original.data.isArchived })}
            />
          )}
        </SimpleTable>
      </Container>
    </SimpleTableProvider>
  )
}

export default BundleList
