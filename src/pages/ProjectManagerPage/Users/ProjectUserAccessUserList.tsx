import { $Any } from '@types'
import { RecordsTable, type RecordsTableProps } from '@shared/containers'
import type { ContextMenuItemType } from '@shared/containers/ContextMenu'
import UserCell from '@components/UserCell'
import AccessGroupsCell from './AccessGroupsCell'

const DEFAULT_SORTING = [{ id: 'user', desc: false }]

type Props = {
  selectedUsers: string[]
  tableList: $Any[]
  isLoading: boolean
  readOnly: boolean
  addButtonDisabled: boolean
  getMenuItems: (user: string) => ContextMenuItemType[]
  onSelectUsers: (selectedUsers: string[]) => void
  onAdd: (user: string) => void
}

/** All users with their access groups */
const ProjectUserAccessUserList = ({
  selectedUsers,
  tableList,
  isLoading,
  readOnly,
  addButtonDisabled,
  onAdd,
  getMenuItems,
  onSelectUsers,
}: Props) => {
  const selection: string[] = tableList
    .map((user) => user.name)
    .filter((name) => selectedUsers.includes(name))

  const columns: RecordsTableProps<$Any>['columns'] = [
    {
      id: 'user',
      header: 'User',
      accessorFn: (user) => user.attrib?.fullName || user.name,
      size: 200,
      cell: ({ row: { original: user } }) => (
        <UserCell
          name={user.name}
          fullName={user.attrib?.fullName}
          self={user.self}
          isMissing={user.isMissing}
        />
      ),
    },
    {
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
          onAdd={onAdd}
          addButtonDisabled={addButtonDisabled}
          selected={selection.includes(user.name)}
        />
      ),
    },
  ]

  return (
    <RecordsTable
      ariaLabel="All users"
      data={tableList}
      columns={columns}
      getRowId={(user) => user.name}
      isLoading={isLoading}
      emptyMessage="No users found. Admins and managers are not listed: they can access every project."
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
