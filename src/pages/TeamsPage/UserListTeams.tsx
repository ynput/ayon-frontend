import { useMemo } from 'react'
import { TablePanel, Section } from '@ynput/ayon-react-components'
import { RecordsTable } from '@shared/containers'
import { useCreateContextMenu } from '@shared/containers/ContextMenu'
import TeamMemberRow from './TeamMemberRow'
import addRemoveMembers from './addRemoveMembers'
import UsersListTeamsSmall from './UsersListTeamsSmall'

const getUserGroup = (user) => user.group

// the user's teams: the selected ones first, then the ones they lead
const UserTeams = ({ teams = {}, selectedTeams }) => {
  const names = Object.keys(teams).sort(
    (a, b) =>
      selectedTeams.includes(b) - selectedTeams.includes(a) || teams[b].leader - teams[a].leader,
  )

  return (
    <span className="ellipsis">
      {names.map((team, i) => (
        <span
          key={team}
          style={{
            color: teams[team].leader ? 'var(--md-sys-color-tertiary)' : 'inherit',
            opacity: selectedTeams.includes(team) ? 1 : 0.5,
          }}
          data-tooltip={teams[team].leader ? 'Team leader' : undefined}
        >
          {team}
          {i < names.length - 1 && ', '}
        </span>
      ))}
    </span>
  )
}

const UserRoles = ({ teams = {}, selectedTeams }) => {
  const rolesOf = (names) => [...new Set(names.flatMap((team) => teams[team].roles))]
  const roles = rolesOf(Object.keys(teams))
  const selectedRoles = rolesOf(Object.keys(teams).filter((team) => selectedTeams.includes(team)))

  return (
    <span className="ellipsis">
      {roles.map((role, i) => (
        <span key={role} style={{ opacity: selectedRoles.includes(role) ? 1 : 0.5 }}>
          {role}
          {i < roles.length - 1 && ', '}
        </span>
      ))}
    </span>
  )
}

const UserListTeams = ({
  selectedUsers = [],
  userList = [],
  onSelectUsers,
  isLoading,
  selectedTeams,
  showAllUsers,
  onShowAllUsers,
  teams = [],
  onUpdateTeams,
  isFullSize = true,
}) => {
  const handleAddRemove = (add = [], remove = [], users) => {
    const updatedTeams = addRemoveMembers(teams, users, add, remove)

    onUpdateTeams(updatedTeams)
  }

  // two arrays one for adding to teams and one for removing from teams
  // only one user that is not in the team is required to add to the team
  function getAddToList(selectedUsers, teams) {
    return teams.filter((team) =>
      selectedUsers.some((user) => !team.members.some((mem) => mem.name === user)),
    )
  }

  // only one user that is in the team is required to remove from the team
  function getRemoveFromList(selectedUsers, teams) {
    return teams.filter((team) =>
      selectedUsers.some((user) => team.members.some((mem) => mem.name === user)),
    )
  }

  function createListItems(
    showAllUsers,
    onShowAllUsers,
    addToList,
    removeFromList,
    handleAddRemoveCommand,
    users = [],
  ) {
    const addToSelectedDisabled =
      !selectedTeams.length || !selectedTeams.some((team) => addToList.some((t) => t.name === team))

    const items = [
      {
        label: showAllUsers ? 'Show all users' : 'Show members only',
        command: onShowAllUsers,
        icon: showAllUsers ? 'visibility' : 'visibility_off',
      },
      {
        label:
          selectedTeams.length > 1 || addToSelectedDisabled
            ? 'Add to selected teams'
            : `Add to ${selectedTeams[0]}`,
        icon: 'add_circle',
        disabled: addToSelectedDisabled,
        command: () => handleAddRemoveCommand(selectedTeams, [], users),
      },
      {
        label: 'Add to team',
        icon: 'add',
        items: addToList.map((team) => ({
          label: team.name,
          icon: 'add',
          command: () => handleAddRemoveCommand([team.name], [], users),
        })),
      },
      {
        label: 'Remove from team',
        icon: 'remove',
        items: removeFromList.map((team) => ({
          label: team.name,
          icon: 'remove',
          command: () => handleAddRemoveCommand([], [team.name], users),
        })),
      },
    ]

    return items
  }

  const [contextMenuShow] = useCreateContextMenu([])

  const getMenuItems = (users) =>
    createListItems(
      showAllUsers,
      onShowAllUsers,
      getAddToList(users, teams),
      getRemoveFromList(users, teams),
      handleAddRemove,
      users,
    )

  // a right-click on the empty space around the rows
  const handleContext = (e) => contextMenuShow(e, getMenuItems(selectedUsers))

  const columns = useMemo(
    () => [
      {
        id: 'name',
        header: 'Username',
        accessorKey: 'name',
        size: 180,
        cell: ({ row }) => <TeamMemberRow rowData={row.original} />,
      },
      {
        id: 'fullName',
        header: 'Full name',
        accessorFn: (user) => user.attrib?.fullName,
        size: 150,
      },
      {
        id: 'teams',
        header: 'Teams',
        accessorKey: 'teamsList',
        size: 150,
        meta: { listTableGrow: true },
        cell: ({ row }) => <UserTeams teams={row.original.teams} selectedTeams={selectedTeams} />,
      },
      {
        id: 'roles',
        header: 'Roles',
        accessorKey: 'rolesList',
        size: 150,
        cell: ({ row }) => <UserRoles teams={row.original.teams} selectedTeams={selectedTeams} />,
      },
    ],
    [selectedTeams],
  )

  const tableProps = {
    ariaLabel: 'Users',
    data: userList,
    getRowId: (user) => user.name,
    getGroup: getUserGroup,
    isLoading,
    emptyMessage: 'No users found',
    multiSelection: true,
    selectedRows: userList.map((user) => user.name).filter((name) => selectedUsers.includes(name)),
    onSelectedRowsChange: onSelectUsers,
    selectOnContextMenu: false,
    // a right-clicked user that is not selected is acted on alone
    rowContextMenuBuilders: [
      (_e, { rowId, isSelected, isGroupRow }) =>
        getMenuItems(isSelected || isGroupRow ? selectedUsers : [rowId]),
    ],
  }

  if (!isFullSize) return <UsersListTeamsSmall {...tableProps} onContextMenu={handleContext} />

  return (
    <Section
      style={{
        height: '100%',
        flex: 1.5,
      }}
    >
      <TablePanel onContextMenu={handleContext}>
        <RecordsTable {...tableProps} columns={columns} />
      </TablePanel>
    </Section>
  )
}

export default UserListTeams
