import { Badge, BadgeWrapper } from '@shared/components'
import { TablePanel } from '@ynput/ayon-react-components'
import { RecordsTable } from '@shared/containers'
import { useDeleteBundleMutation, useUpdateBundleMutation } from '@shared/api'
import { useMemo } from 'react'
import { confirmDelete } from '@shared/util'
import { toast } from 'react-toastify'
import styled from 'styled-components'
import { getPlatformShortcutKey, KeyMode } from '@shared/util/platform'

const StyledTable = styled(RecordsTable)`
  .table-list-row.archived {
    opacity: 0.5;
  }
`

const formatStatus = (bundle) => (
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

const COLUMNS = [
  {
    id: 'name',
    header: 'Name',
    size: 200,
    meta: { listTableGrow: true },
    accessorFn: (b) => (b.isArchived ? `${b.name} (archived)` : b.name),
  },
  {
    id: 'status',
    header: 'Status',
    size: 170,
    minSize: 100,
    cell: ({ row }) => formatStatus(row.original),
  },
]

const getBundleId = (bundle) => bundle.name

const getBundleClassName = (bundle) => (bundle.isArchived ? 'archived' : undefined)

const BundleList = ({
  selectedBundles = /** @type {string[]} */ ([]),
  onBundleSelect,
  bundleList,
  isLoading,
  onDuplicate,
  onCopySettings,
  toggleBundleStatus,
  errorMessage,
  developerMode,
}) => {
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

  const onArchive = async (bundles = [], isArchived = true) => {
    try {
      await Promise.all(
        bundles.map((bundle) => {
          const patch = { ...bundle, isArchived }
          return updateBundle({
            bundleName: bundle.name,
            bundlePatchModel: { isArchived },
            patch,
          }).unwrap()
        }),
      )

      toast.success(`Bundles ${isArchived ? 'archived' : 'un-archived'}`)
    } catch (error) {
      toast.error('Error archiving bundles')
    }
  }

  const onDelete = async (selected = []) =>
    confirmDelete({
      label: `${selected.length} bundles`,
      accept: async () => {
        try {
          // delete all selected bundles
          await Promise.all(selected.map((name) => deleteBundle({ name }).unwrap()))

          // drop the deleted bundles from the selection
          onBundleSelect(selectedBundles.filter((name) => !selected.includes(name)))
        } catch (error) {
          toast.error('Error deleting bundles')
        }
      },
    })

  const getBundleStatusItem = (status, bundle, disabledExtra, multipleSelected) => {
    const key = 'is' + status.charAt(0).toUpperCase() + status.slice(1)
    const setLabel = 'Set ' + status
    const unsetLabel = 'Unset ' + status
    const isStatus = bundle[key]
    const label = isStatus ? unsetLabel : setLabel
    const icon = isStatus ? 'remove' : 'add'
    const command = () => toggleBundleStatus(status, bundle.name)
    const disabled = multipleSelected || disabledExtra
    return { label, icon, command, disabled }
  }

  // a right-clicked bundle outside the selection is acted on alone, without selecting it
  const getMenuItems = (e, { row, selectedRows: newSelection }) => {
    const multipleSelected = newSelection.length > 1

    const ctxMenuItems = []
    // active bundle is the bundle that is right clicked on
    // you can only set production, staging, dev status on one bundle at a time
    const activeBundle = row.original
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

  return (
    <TablePanel>
      <StyledTable
        ariaLabel="Bundles"
        data={sortedBundleList}
        columns={COLUMNS}
        getRowId={getBundleId}
        getRowClassName={getBundleClassName}
        isLoading={isLoading}
        emptyMessage={errorMessage ? 'Error: ' + errorMessage : 'No bundles found'}
        multiSelection
        selectedRows={selectedBundles}
        onSelectedRowsChange={onBundleSelect}
        selectOnContextMenu={false}
        rowContextMenuBuilders={[getMenuItems]}
      />
    </TablePanel>
  )
}

export default BundleList
