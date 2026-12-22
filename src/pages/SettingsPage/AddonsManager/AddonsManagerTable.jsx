import { useMemo } from 'react'
import BundleStatus from './BundleStatus/BundleStatus'
import { Button, Section, TablePanel } from '@ynput/ayon-react-components'
import { RecordsTable } from '@shared/containers'
import { confirmDelete } from '@shared/util'
import clsx from 'clsx'
import { EmptyPlaceholder } from '@shared/components'

const AddonsManagerTable = ({
  title = '',
  header,
  isArchive = false,
  field = '',
  selection = [],
  value = [],
  onChange,
  onDelete,
  onDeleteSuccess,
  extraContext,
  sortFunction,
  emptyMessage,
  emptyIcon,
  // a prompt whose prerequisite can't be met yet: smaller and grey
  emptyMuted = false,
  isLoading,
  footer,
}) => {
  const deleteLabel = isArchive ? 'Archive' : 'Uninstall'
  const deleteIcon = isArchive ? 'archive' : 'delete'
  const tableSelection = value.filter((d) => selection.includes(d[field]))

  const handleDelete = async (e, selected) => {
    e?.preventDefault()

    confirmDelete({
      label: title,
      message: (
        <ul>
          {selected.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      ),
      accept: async () => await onDelete(selected),
      onSuccess: () => onDeleteSuccess && onDeleteSuccess(selected),
      isArchive,
    })
  }

  const createContextItems = (selected, enabled) => {
    let items = []

    if (onDelete) {
      items.push({
        label: deleteLabel,
        icon: deleteIcon,
        disabled: !enabled,
        command: () => handleDelete(undefined, selected),
      })
    }

    if (extraContext) {
      items = items.concat(extraContext(selected))
    }

    return items
  }

  // a right-clicked row outside the selection is acted on alone, without selecting it
  const getMenuItems = (_e, { selectedRows: contextSelection }) => {
    // check new selection is deletable
    const deleteEnabled =
      contextSelection.length &&
      contextSelection.every((d) => {
        const v = value.find((v) => v[field] === d)
        if (v) return !v.status.filter((s) => s !== 'error').length
        return false
      })

    return createContextItems(contextSelection, deleteEnabled)
  }

  const columns = useMemo(
    () => [
      {
        id: 'name',
        header: title,
        accessorKey: field,
        size: 200,
        meta: { listTableGrow: true },
        sortingFn: sortFunction ? (a, b) => sortFunction(1)(a.original, b.original) : 'auto',
        cell: ({ row: { original: d } }) => (
          <span
            className="ellipsis"
            data-tooltip={d.tooltip}
            data-tooltip-delay={0}
            data-tooltip-as={'pre'}
            style={{ width: '100%' }}
          >
            {d[field]} {d.suffix}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        size: 110,
        // the most used first
        accessorFn: (d) => -d.status.length,
        cell: ({ row }) => <BundleStatus statuses={row.original.status} />,
      },
    ],
    [title, field, sortFunction],
  )

  return (
    <Section style={{ height: '100%' }}>
      {onDelete && (
        <Button
          icon={deleteIcon}
          disabled={tableSelection.some((v) => v.status?.filter((s) => s !== 'error').length)}
          onClick={(e) => handleDelete(e, selection)}
          style={{ alignSelf: 'flex-start', width: 'auto' }}
        >
          {deleteLabel} {title.toLowerCase()}
        </Button>
      )}
      {header && header}
      <TablePanel style={{ height: '100%' }}>
        <RecordsTable
          ariaLabel={title}
          data={value}
          columns={columns}
          getRowId={(d) => d[field]}
          isLoading={isLoading}
          loadingRows={5}
          enableSorting
          multiSelection
          selectedRows={tableSelection.map((d) => d[field])}
          onSelectedRowsChange={onChange}
          selectOnContextMenu={false}
          rowContextMenuBuilders={[getMenuItems]}
        />
        {!value.length && !isLoading && (
          <EmptyPlaceholder
            icon={emptyIcon}
            message={emptyMessage}
            className={clsx({ 'compact muted': emptyMuted })}
          />
        )}
      </TablePanel>
      {footer}
    </Section>
  )
}

export default AddonsManagerTable
