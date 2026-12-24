import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import clsx from 'clsx'
import { Icon } from '@ynput/ayon-react-components'
import { TableListHeader, type TableListHeaderItem } from '@shared/components/TableListHeader'
import type { ContextMenuItemType } from '@shared/containers/ContextMenu'
import { RecordsTable } from '@shared/containers'
import { Container } from '@shared/containers/SimpleTable'
import { ProfileRow } from '@pages/SettingsPage/UsersSettings/UserList'
import addRemoveMembers from './addRemoveMembers'
import * as Styled from './UserListTeams.styled'
import type { Team, TeamUser } from './TeamsPage.types'

interface UserListTeamsProps {
  selectedUsers?: string[]
  userList?: TeamUser[]
  onSelectUsers: (userNames: string[]) => void
  isLoading?: boolean
  // can only view the teams: no adding to and removing from them
  readOnly?: boolean
  search: string
  onSearch: (search: string) => void
  selectedTeams: string[]
  showTeamUsersOnly?: boolean
  // without it, the list has no button to show only the members of the selected teams
  onToggleTeamUsersOnly?: () => void
  teams?: Team[]
  onUpdateTeams?: (teams: Team[]) => void
  // the users alone, without the teams they are on
  hideTeams?: boolean
}

interface UserTeamsProps {
  teams: TeamUser['teams']
  selectedTeams: string[]
}

// the selected teams first, then the ones the user leads
const UserTeams = ({ teams, selectedTeams }: UserTeamsProps) => {
  const names = Object.keys(teams).sort(
    (a, b) =>
      Number(selectedTeams.includes(b)) - Number(selectedTeams.includes(a)) ||
      Number(teams[b].leader) - Number(teams[a].leader),
  )

  return (
    <Styled.Names className="ellipsis">
      {names.map((name, i) => (
        <span
          key={name}
          className={clsx('name', {
            leader: teams[name].leader,
            selected: selectedTeams.includes(name),
          })}
          data-tooltip={teams[name].leader ? 'Team leader' : undefined}
        >
          {name}
          {i < names.length - 1 && ', '}
        </span>
      ))}
    </Styled.Names>
  )
}

const UserRoles = ({ teams, selectedTeams }: UserTeamsProps) => {
  const rolesOf = (names: string[]) => [...new Set(names.flatMap((name) => teams[name].roles))]
  const names = Object.keys(teams)
  const selectedRoles = rolesOf(names.filter((name) => selectedTeams.includes(name)))
  const roles = [...new Set([...selectedRoles, ...rolesOf(names)])]

  return (
    <Styled.Names className="ellipsis">
      {roles.map((role, i) => (
        <span key={role} className={clsx('name', { selected: selectedRoles.includes(role) })}>
          {role}
          {i < roles.length - 1 && ', '}
        </span>
      ))}
    </Styled.Names>
  )
}

const getUserId = (user: TeamUser) => user.name

// empty values first, like the users table of the settings
const sortByText =
  (getText: (user: TeamUser) => string | undefined): ColumnDef<TeamUser>['sortingFn'] =>
  (a, b) =>
    (getText(a.original) || '').localeCompare(getText(b.original) || '', undefined, {
      numeric: true,
    })

const UserListTeams = ({
  selectedUsers = [],
  userList = [],
  onSelectUsers,
  isLoading = false,
  readOnly,
  search,
  onSearch,
  selectedTeams,
  showTeamUsersOnly = false,
  onToggleTeamUsersOnly,
  teams = [],
  onUpdateTeams,
  hideTeams,
}: UserListTeamsProps) => {
  // the search row closes with its button, but a search from the url opens it
  const [searchOpen, setSearchOpen] = useState(false)
  const handleSearch = (search: string | undefined) => {
    setSearchOpen(search !== undefined)
    onSearch(search ?? '')
  }

  const canEdit = !readOnly && !!onUpdateTeams

  const membersOnlyItem = {
    label: showTeamUsersOnly ? 'Show all users' : 'Show members only',
    icon: showTeamUsersOnly ? 'visibility' : 'visibility_off',
  }

  const getMenuItems = (users: string[]): ContextMenuItemType[] => {
    const addRemove = (add: string[], remove: string[]) => () =>
      onUpdateTeams?.(addRemoveMembers(teams, users, add, remove))
    const isMember = (team: Team, user: string) => team.members.some((mem) => mem.name === user)
    // one user that is not on the team is enough to add to it, one that is on it to remove from it
    const addToList = teams.filter((team) => users.some((user) => !isMember(team, user)))
    const removeFromList = teams.filter((team) => users.some((user) => isMember(team, user)))
    const addToSelectedDisabled = !addToList.some((team) => selectedTeams.includes(team.name))

    const items: (ContextMenuItemType | false)[] = [
      !!onToggleTeamUsersOnly && { ...membersOnlyItem, command: onToggleTeamUsersOnly },
      canEdit && {
        label:
          selectedTeams.length > 1 || addToSelectedDisabled
            ? 'Add to selected teams'
            : `Add to ${selectedTeams[0]}`,
        icon: 'add_circle',
        disabled: addToSelectedDisabled,
        command: addRemove(selectedTeams, []),
      },
      canEdit && {
        label: 'Add to team',
        icon: 'add',
        disabled: !addToList.length,
        items: addToList.map(({ name }) => ({
          label: name,
          icon: 'add',
          command: addRemove([name], []),
        })),
      },
      canEdit && {
        label: 'Remove from team',
        icon: 'remove',
        disabled: !removeFromList.length,
        items: removeFromList.map(({ name }) => ({
          label: name,
          icon: 'remove',
          command: addRemove([], [name]),
        })),
      },
    ]
    return items.filter((item) => item !== false)
  }

  const headerItems: TableListHeaderItem[] = onToggleTeamUsersOnly
    ? [
        {
          id: 'members-only',
          ...membersOnlyItem,
          isPinned: true,
          active: showTeamUsersOnly,
          onClick: onToggleTeamUsersOnly,
        },
      ]
    : []

  const columns = useMemo(() => {
    const columns: (ColumnDef<TeamUser, any> | false)[] = [
      {
        id: 'name',
        header: 'Username',
        size: 200,
        accessorFn: getUserId,
        sortingFn: sortByText(getUserId),
        cell: ({ row: { original: user } }) => (
          <Styled.Username>
            {/* the icon says that the user is missing, the name keeps its colour */}
            <ProfileRow rowData={{ name: user.name }} />
            {user.isMissing && (
              <Icon icon="warning" className="missing" data-tooltip={user.missingReason} />
            )}
          </Styled.Username>
        ),
      },
      {
        id: 'fullName',
        header: 'Full name',
        size: 180,
        accessorFn: (user) => user.attrib?.fullName,
        sortingFn: sortByText((user) => user.attrib?.fullName),
      },
      !hideTeams && {
        id: 'teams',
        header: 'Teams',
        size: 180,
        accessorFn: getUserId,
        sortingFn: sortByText((user) => user.teamsList.join(', ')),
        cell: ({ row }) => <UserTeams teams={row.original.teams} selectedTeams={selectedTeams} />,
      },
      !hideTeams && {
        id: 'roles',
        header: 'Roles',
        size: 200,
        accessorFn: getUserId,
        sortingFn: sortByText((user) => user.rolesList.join(', ')),
        cell: ({ row }) => <UserRoles teams={row.original.teams} selectedTeams={selectedTeams} />,
      },
    ]
    return columns
      .filter((column) => column !== false)
      .map((column): ColumnDef<TeamUser, any> => ({ sortUndefined: false, ...column }))
  }, [selectedTeams, hideTeams])

  return (
    <Container>
      <TableListHeader
        title="Users"
        menuItems={headerItems}
        searchLabel="Search users"
        search={searchOpen || search ? search : undefined}
        onSearch={handleSearch}
      />
      <RecordsTable
        ariaLabel="Users"
        stateKey={hideTeams ? undefined : 'team-users-table'}
        data={userList}
        columns={columns}
        getRowId={getUserId}
        isLoading={isLoading}
        emptyMessage="No users found"
        enableSorting
        enableColumnReordering
        multiSelection
        selectedRows={userList.map(getUserId).filter((name) => selectedUsers.includes(name))}
        onSelectedRowsChange={onSelectUsers}
        // a right-clicked user that is not selected is acted on alone
        selectOnContextMenu={false}
        rowContextMenuBuilders={[(_e, { selectedRows }) => getMenuItems(selectedRows)]}
      />
    </Container>
  )
}

export default UserListTeams
