import { useMemo } from 'react'
import { $Any } from '@types'
import UserImage from '@shared/components/UserImage'
import SimpleTable, {
  SimpleTableCellTemplate,
  SimpleTableProvider,
  type SimpleTableRow,
} from '@shared/containers/SimpleTable'
import type { ContextMenuItemType } from '@shared/containers/ContextMenu'
import { ActionButton, CompactPlaceholder, RowActions } from './ProjectUserAccess.styled'

type Props = {
  accessGroup: string
  users: $Any[]
  selectedUsers: string[]
  readOnly: boolean
  showAddMoreButton: boolean
  addButtonDisabled: boolean
  getMenuItems: (user: string) => ContextMenuItemType[]
  onSelectUsers: (selectedUsers: string[]) => void
  onAdd: (user: string) => void
  onRemove: (user: string) => void
}

/** The users of an access group, as tall as its rows */
const ProjectUserAccessGroupUserList = ({
  accessGroup,
  users,
  selectedUsers,
  readOnly,
  showAddMoreButton,
  addButtonDisabled,
  getMenuItems,
  onSelectUsers,
  onAdd,
  onRemove,
}: Props) => {
  const tableData = useMemo(
    () =>
      users
        .map(
          ({ name, attrib, self }): SimpleTableRow => ({
            id: name,
            name,
            label: attrib?.fullName || name,
            startContent: <UserImage name={name} highlight={self} size={22} />,
            subRows: [],
            data: { id: name },
          }),
        )
        .sort((a, b) => a.label.localeCompare(b.label)),
    [users],
  )
  const selection = users.map(({ name }) => name).filter((name) => selectedUsers.includes(name))

  if (!users.length) {
    return (
      <CompactPlaceholder>
        <p>No users assigned</p>
      </CompactPlaceholder>
    )
  }

  // shown while the row is hovered; they act on its user, not on a click on the row
  const getActions = (user: string) => (
    <RowActions onClick={(e) => e.stopPropagation()}>
      {showAddMoreButton && !selection.length && (
        <ActionButton
          disabled={addButtonDisabled}
          data-tooltip={addButtonDisabled ? 'No project selected' : undefined}
          variant="text"
          icon="add"
          onClick={() => onAdd(user)}
        >
          Add more
        </ActionButton>
      )}
      <ActionButton icon="remove" variant="filled" onClick={() => onRemove(user)}>
        Remove <span className="shortcut">R</span>
      </ActionButton>
    </RowActions>
  )

  return (
    <SimpleTableProvider
      rowSelection={Object.fromEntries(selection.map((name) => [name, true]))}
      onRowSelectionChange={(rows) => onSelectUsers(Object.keys(rows))}
    >
      <SimpleTable
        ariaLabel={`Users with ${accessGroup} access`}
        data={tableData}
        isLoading={false}
        enableClickToDeselect={false}
        fitContent
        rowIdPrefix={accessGroup}
        rowContextMenuBuilders={readOnly ? [] : [(_e, { rowId }) => getMenuItems(rowId)]}
      >
        {(props, row) => (
          <SimpleTableCellTemplate
            {...props}
            endContent={readOnly ? undefined : getActions(row.id)}
          />
        )}
      </SimpleTable>
    </SimpleTableProvider>
  )
}

export default ProjectUserAccessGroupUserList
