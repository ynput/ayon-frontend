import { $Any } from '@types'
import { RecordsTable, type RecordsTableProps } from '@shared/containers'
import type { ContextMenuItemType } from '@shared/containers/ContextMenu'
import { CompactPlaceholder } from './ProjectUserAccess.styled'
import UserCell from './UserCell'
import AccessGroupsCell from './AccessGroupsCell'

const ROW_HEIGHT = 32
const DEFAULT_SORTING = [{ id: 'user', desc: false }]

type Props = {
  selectedProjects: string[]
  selectedUsers: string[]
  tableList: $Any[]
  accessGroup?: string
  isLoading: boolean
  readOnly: boolean
  header?: string
  emptyMessage: string
  showAddButton?: boolean
  showAddMoreButton?: boolean
  showAccessGroups?: boolean
  getMenuItems: (user: string) => ContextMenuItemType[]
  onSelectUsers: (selectedUsers: string[]) => void
  onAdd: ({ accessGroup, users }: { accessGroup?: string; users: string[] }) => void
  onRemove?: (users?: string[]) => void
}

/** The users of an access group as tall as its rows, or without one all users with their groups */
const ProjectUserAccessUserList = ({
  selectedProjects,
  selectedUsers,
  tableList,
  accessGroup,
  isLoading,
  readOnly,
  header,
  emptyMessage,
  showAddButton = false,
  showAddMoreButton = false,
  showAccessGroups = false,
  onAdd,
  onRemove,
  getMenuItems,
  onSelectUsers,
}: Props) => {
  const selection: string[] = tableList
    .map((user) => user.name)
    .filter((name) => selectedUsers.includes(name))

  if (tableList.length === 0) {
    return (
      <CompactPlaceholder>
        {header && <p className="header">{header}</p>}
        <p>{emptyMessage}</p>
      </CompactPlaceholder>
    )
  }

  const columns: RecordsTableProps<$Any>['columns'] = [
    {
      id: 'user',
      header,
      accessorFn: (user) => user.attrib?.fullName || user.name,
      size: 200,
      meta: { listTableGrow: !showAccessGroups },
      cell: ({ row: { original: user } }) => (
        <UserCell
          rowData={user}
          showAddButton={showAddButton}
          showAddMoreButton={showAddMoreButton}
          readOnly={readOnly}
          onAdd={(name) => onAdd({ accessGroup, users: [name] })}
          onRemove={onRemove && (() => onRemove([user.name]))}
          showButtonsOnHover={!showAccessGroups && selection.length === 0}
          addButtonDisabled={selectedProjects.length === 0}
          selected={selection.includes(user.name)}
        />
      ),
    },
  ]
  if (showAccessGroups) {
    columns.push({
      id: 'accessGroups',
      header: 'Project access groups',
      accessorFn: (user) =>
        user.assignedAccessGroups?.map((ag: { accessGroup: string }) => ag.accessGroup).join(', '),
      size: 200,
      meta: { listTableGrow: true },
      cell: ({ row: { original: user } }) => (
        <AccessGroupsCell
          data={user}
          readOnly={readOnly}
          onAdd={(name) => onAdd({ accessGroup, users: [name] })}
          addButtonDisabled={selectedProjects.length === 0}
          selected={selection.includes(user.name)}
        />
      ),
    })
  }

  return (
    <RecordsTable
      ariaLabel={accessGroup ? `Users with ${accessGroup} access` : 'All users'}
      data={tableList}
      columns={columns}
      getRowId={(user) => user.name}
      isLoading={isLoading}
      hideHeader={!header}
      rowHeight={ROW_HEIGHT}
      style={accessGroup ? { height: tableList.length * ROW_HEIGHT } : undefined}
      enableSorting
      defaultSorting={DEFAULT_SORTING}
      multiSelection
      selectedRows={selection}
      onSelectedRowsChange={onSelectUsers}
      selectOnContextMenu={false}
      rowContextMenuBuilders={readOnly ? undefined : [(_e, { rowId }) => getMenuItems(rowId)]}
    />
  )
}

export default ProjectUserAccessUserList
