import { useMemo, useState, type CSSProperties, type MouseEvent } from 'react'
import clsx from 'clsx'
import { Icon } from '@ynput/ayon-react-components'
import UserImage from '@shared/components/UserImage'
import { TableListHeader, type TableListHeaderItem } from '@shared/components/TableListHeader'
import { useCreateContextMenu, type ContextMenuItemType } from '@shared/containers/ContextMenu'
import SimpleTable, {
  Container,
  SimpleTableProvider,
  type SimpleTableRow,
} from '@shared/containers/SimpleTable'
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
  style?: CSSProperties
}

interface UserTeamsProps {
  teams: TeamUser['teams']
  selectedTeams: string[]
}

// the user's teams with their roles: the selected ones first, then the ones they lead
const UserTeams = ({ teams, selectedTeams }: UserTeamsProps) => {
  const names = Object.keys(teams).sort(
    (a, b) =>
      Number(selectedTeams.includes(b)) - Number(selectedTeams.includes(a)) ||
      Number(teams[b].leader) - Number(teams[a].leader),
  )

  return (
    <Styled.Teams>
      {names.map((name) => {
        const { leader, roles } = teams[name]
        return (
          <Styled.Team
            key={name}
            className={clsx({ leader, selected: selectedTeams.includes(name) })}
            data-tooltip={leader ? 'Team leader' : undefined}
          >
            <span className="team">{name}</span>
            {!!roles.length && <span className="roles"> · {roles.join(', ')}</span>}
          </Styled.Team>
        )
      })}
    </Styled.Teams>
  )
}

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
  style,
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

  // a right-click on the empty space around the rows
  const [showContextMenu] = useCreateContextMenu([])
  const handleContextMenu = (e: MouseEvent) => {
    const items = getMenuItems(selectedUsers)
    if (items.length) showContextMenu(e, items)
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

  const tableData = useMemo(
    () =>
      userList.map((user): SimpleTableRow => {
        const { name, attrib, isMissing, missingReason } = user
        const fullName = attrib?.fullName
        return {
          id: name,
          name,
          label: fullName || name,
          startContent: <UserImage name={name} size={24} />,
          endContent: (
            <Styled.Details>
              {fullName && <span className="username">{name}</span>}
              {isMissing && (
                <Icon icon="warning" className="missing" data-tooltip={missingReason} />
              )}
              {!hideTeams && <UserTeams teams={user.teams} selectedTeams={selectedTeams} />}
            </Styled.Details>
          ),
          subRows: [],
          data: { id: name },
        }
      }),
    [userList, selectedTeams, hideTeams],
  )

  return (
    <SimpleTableProvider
      rowSelection={Object.fromEntries(
        userList.filter(({ name }) => selectedUsers.includes(name)).map(({ name }) => [name, true]),
      )}
      onRowSelectionChange={(rows) => onSelectUsers(Object.keys(rows))}
    >
      <Container style={style}>
        <TableListHeader
          title="Users"
          menuItems={headerItems}
          searchLabel="Search users"
          search={searchOpen || search ? search : undefined}
          onSearch={handleSearch}
        />
        <SimpleTable
          ariaLabel="Users"
          data={tableData}
          isLoading={isLoading}
          emptyMessage="No users found"
          emptyIcon="person"
          rowIdPrefix="user"
          // a right-clicked user that is not selected is acted on alone
          rowContextMenuBuilders={[(_e, { selectedRows }) => getMenuItems(selectedRows)]}
          onContextMenu={handleContextMenu}
        >
          {(props) => <Styled.UserCell {...props} />}
        </SimpleTable>
      </Container>
    </SimpleTableProvider>
  )
}

export default UserListTeams
