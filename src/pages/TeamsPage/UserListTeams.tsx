import { useMemo, type MouseEvent } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { TablePanel, Section } from '@ynput/ayon-react-components'
import { RecordsTable, type RecordsTableProps } from '@shared/containers'
import { useCreateContextMenu, type ContextMenuItemType } from '@shared/containers/ContextMenu'
import TeamMemberRow from './TeamMemberRow'
import addRemoveMembers from './addRemoveMembers'
import UsersListTeamsSmall from './UsersListTeamsSmall'
import type { Team, TeamUser } from './TeamsPage.types'

interface UserTeamsProps {
  teams?: TeamUser['teams']
  selectedTeams: string[]
}

interface UserListTeamsProps {
  selectedUsers?: string[]
  userList?: TeamUser[]
  onSelectUsers: (userNames: string[]) => void
  isLoading?: boolean
  selectedTeams: string[]
  showAllUsers: boolean
  onShowAllUsers?: () => void
  teams?: Team[]
  onUpdateTeams?: (teams: Team[]) => void
  isFullSize?: boolean
}

const getUserGroup = (user: TeamUser) => user.group

// the user's teams: the selected ones first, then the ones they lead
const UserTeams = ({ teams = {}, selectedTeams }: UserTeamsProps) => {
  const names = Object.keys(teams).sort(
    (a, b) =>
      Number(selectedTeams.includes(b)) - Number(selectedTeams.includes(a)) ||
      Number(teams[b].leader) - Number(teams[a].leader),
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

const UserRoles = ({ teams = {}, selectedTeams }: UserTeamsProps) => {
  const rolesOf = (names: string[]) => [...new Set(names.flatMap((team) => teams[team].roles))]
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
}: UserListTeamsProps) => {
  const handleAddRemove = (add: string[], remove: string[], users: string[]) => {
    const updatedTeams = addRemoveMembers(teams, users, add, remove)

    onUpdateTeams?.(updatedTeams)
  }

  // two arrays one for adding to teams and one for removing from teams
  // only one user that is not in the team is required to add to the team
  function getAddToList(selectedUsers: string[], teams: Team[]) {
    return teams.filter((team) =>
      selectedUsers.some((user) => !team.members.some((mem) => mem.name === user)),
    )
  }

  // only one user that is in the team is required to remove from the team
  function getRemoveFromList(selectedUsers: string[], teams: Team[]) {
    return teams.filter((team) =>
      selectedUsers.some((user) => team.members.some((mem) => mem.name === user)),
    )
  }

  function createListItems(
    showAllUsers: boolean,
    onShowAllUsers: (() => void) | undefined,
    addToList: Team[],
    removeFromList: Team[],
    handleAddRemoveCommand: typeof handleAddRemove,
    users: string[] = [],
  ) {
    const addToSelectedDisabled =
      !selectedTeams.length || !selectedTeams.some((team) => addToList.some((t) => t.name === team))

    const items: ContextMenuItemType[] = [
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

  const getMenuItems = (users: string[]) =>
    createListItems(
      showAllUsers,
      onShowAllUsers,
      getAddToList(users, teams),
      getRemoveFromList(users, teams),
      handleAddRemove,
      users,
    )

  // a right-click on the empty space around the rows
  const handleContext = (e: MouseEvent) => contextMenuShow(e, getMenuItems(selectedUsers))

  const columns = useMemo<ColumnDef<TeamUser, any>[]>(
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

  const tableProps: Omit<RecordsTableProps<TeamUser>, 'columns'> = {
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
