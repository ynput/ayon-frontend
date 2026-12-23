import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useGetTeamsQuery } from '@queries/team/getTeams'
import TeamList from '@containers/TeamList'
import { ArrayParam, useQueryParam } from 'use-query-params'
import {
  Button,
  InputSwitch,
  InputText,
  SaveButton,
  Section,
  Spacer,
  Dialog,
} from '@ynput/ayon-react-components'
import SearchInput from '@components/SearchInput'
import ProjectManagerPageLayout from '../ProjectManagerPage/ProjectManagerPageLayout'
import UserListTeams from './UserListTeams'
import { useGetUsersQuery } from '@shared/api'
import TeamUsersDetails from './TeamUsersDetails'
import TeamDetails from './TeamDetails'
import { useDeleteTeamMutation, useUpdateTeamsMutation } from '@queries/team/updateTeams'
import { toast, type Id } from 'react-toastify'
import CreateNewTeam from './CreateNewTeam/CreateNewTeam'
import styled from 'styled-components'
import useSearchFilter from '@hooks/useSearchFilter'
import { useSearchParams } from 'react-router-dom'
import { confirmDelete } from '@shared/util'
import DocumentTitle from '@components/DocumentTitle/DocumentTitle'
import type { SettingsUser } from '@pages/SettingsPage/UsersSettings/UsersSettings.types'
import type { Team, TeamUser, UpdateTeamsConfig } from './TeamsPage.types'

const SectionStyled = styled(Section)`
  align-items: start;
  height: 100%;
  flex: 1 1 0%;

  min-width: 450px;
  max-width: 450px;

  /* maxWidth smaller min-width */
  @media (max-width: 1200px) {
    min-width: 370px;
  }

  /* maxWidth smaller min-width */
  @media (max-width: 1024px) {
    min-width: 320px;
  }
`

interface TeamsPageProps {
  projectName: string
  projectList?: ReactNode
  // not an admin or manager: can only view the teams
  isUser?: boolean
}

const TeamsPage = ({ projectName, projectList, isUser }: TeamsPageProps) => {
  // QUERY PARAMS STATE
  const [searchParams] = useSearchParams()
  const queryNames = searchParams.getAll('name')

  // STATES
  const [selectedUsers, setSelectedUsers] = useState<string[]>([])
  const [showTeamUsersOnly, setShowTeamUsersOnly] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)
  const [createTeamOpen, setCreateTeamOpen] = useState(false)
  // duplicate team
  const [duplicateTeamNameVisible, setDuplicateTeamNameVisible] = useState(false)
  const [duplicateTeamName, setDuplicateTeamName] = useState('')

  // Set selected users based on query params
  // set initial selected users
  useEffect(() => {
    if (queryNames.length) {
      setSelectedUsers(queryNames)
      // remove from url
      searchParams.delete('name')
      window.history.replaceState({}, '', `${window.location.pathname}?${searchParams}`)
    }
  }, [])

  // RTK QUERY HOOKS
  const {
    data: teamsData = [],
    isLoading: isLoadingTeams,
    isError: isErrorTeams,
  } = useGetTeamsQuery({ projectName, showMembers: true }, { skip: !projectName })
  const teams: Team[] = teamsData
  if (isErrorTeams) toast.error('Unable to load teams')

  const {
    data: usersData = [],
    isLoading: isLoadingUsers,
    isError: isErrorUsers,
  } = useGetUsersQuery({}, { skip: !projectName || isUser })

  const isUsersInvalid = isErrorUsers || !Array.isArray(usersData)
  const allUsers: SettingsUser[] = isUsersInvalid ? [] : usersData
  if (isUsersInvalid) toast.error('Unable to load users')

  // filter out users that have 0 accessGroups for the selected projects
  const users = useMemo(
    () =>
      allUsers.filter(
        (user) =>
          user.isAdmin ||
          user.isManager ||
          (user.accessGroups[projectName] && user.accessGroups[projectName].length),
      ),
    [allUsers, projectName],
  )

  // RTK MUTATIONS
  // delete team
  const [deleteTeam] = useDeleteTeamMutation()
  // update multiple teams
  const [updateTeams, { isLoading: isUpdatingTeams }] = useUpdateTeamsMutation()

  const [teamsParam = [], setSelectedTeams] = useQueryParam('teams', ArrayParam)
  const selectedTeams = teamsParam as string[]

  // Merge users and teams data

  const allUserList = useMemo(() => {
    const usersObject: Record<string, TeamUser> = {}
    const userList: TeamUser[] = []

    // isUser doesn't have access to users list
    if (!isUser || !users) {
      // team members that are not listed (deleted users, or no access to the project) so they can be removed
      const listedUserNames = new Set(users.map((user) => user.name))
      const allUsersByName = new Map(allUsers.map((user) => [user.name, user]))
      const missingMembers = [...new Set(teams.flatMap((team) => team.members.map((m) => m.name)))]
        .filter((name) => !listedUserNames.has(name))
        .map((name) => {
          const user = allUsersByName.get(name)
          return {
            ...(user || { name, attrib: {} as Partial<SettingsUser['attrib']> }),
            isMissing: true,
            missingReason: user ? 'User has no access to this project' : 'User does not exist',
          }
        })

      // admins and managers for editing
      const editableUsers = [...users, ...missingMembers]
      editableUsers.forEach((user) => {
        const userTeams: TeamUser['teams'] = {}
        const teamsList: string[] = []
        let rolesList: string[] = []
        let leader = false

        teams.forEach((team) => {
          const member = team.members.find((member) => member.name === user.name)
          if (member) {
            userTeams[team.name] = {
              leader: member.leader,
              roles: member.roles,
            }
            teamsList.push(team.name)
            rolesList = [...rolesList, ...member.roles]
            leader = member.leader
          }
        })

        const isTeamSelected = selectedTeams.some((team) => teamsList.includes(team))

        const group = isTeamSelected
          ? 'On a selected team'
          : teamsList.filter((t) => !selectedTeams.includes(t)).length
          ? selectedTeams.length
            ? 'On other teams'
            : 'On teams'
          : 'On no teams'

        // Include any other user data in the merged object
        usersObject[user.name] = {
          teams: userTeams,
          ...user,
          teamsList,
          rolesList,
          isTeamSelected: isTeamSelected,
          group,
          leader,
        }

        userList.push(usersObject[user.name])
      })
    } else {
      // users for viewing
      // we need to get the users from the teams
      teams.forEach((team) => {
        team.members.forEach((member) => {
          if (!usersObject[member.name]) {
            const user: TeamUser = { name: member.name, teams: {}, teamsList: [], rolesList: [] }
            usersObject[member.name] = user
            userList.push(user)
          }
          const user = usersObject[member.name]
          user.teams[team.name] = { leader: member.leader, roles: member.roles }
          user.teamsList.push(team.name)
          user.rolesList.push(...member.roles)
        })
      })
    }

    return userList
  }, [users, allUsers, teams, selectedTeams])

  // SORTING
  const userList = useMemo(() => {
    const sortedList = [...allUserList]
    // sort users by name
    sortedList.sort((a, b) => a.name.localeCompare(b.name))

    // then sort by how many teams they are on
    sortedList.sort((a, b) => {
      const aTeams = Object.keys(a.teams).length
      const bTeams = Object.keys(b.teams).length

      if (aTeams > bTeams) return -1
      if (aTeams < bTeams) return 1
      return 0
    })

    // sort by if on selected teams
    sortedList.sort((a, b) => {
      const aOnTeam = selectedTeams.some((team) => a.teamsList.includes(team))
      const bOnTeam = selectedTeams.some((team) => b.teamsList.includes(team))

      if (aOnTeam && !bOnTeam) return -1
      if (!aOnTeam && bOnTeam) return 1
      return 0
    })

    return sortedList
  }, [allUserList, selectedTeams])

  // filter users by team if showTeamUsersOnly is true
  const filteredUserList = useMemo(() => {
    let filteredUsers = userList

    if (showTeamUsersOnly) {
      filteredUsers = filteredUsers.filter((user) => selectedTeams.some((team) => user.teams[team]))
    }

    return filteredUsers
  }, [showTeamUsersOnly, userList, selectedTeams])

  const searchableFields = ['name', 'attrib.fullName', 'teamsList', 'rolesList', 'leader']
  // filter users using search
  const [search, setSearch, searchedUsers] = useSearchFilter(
    searchableFields,
    filteredUserList,
    'users',
  )

  // find all roles on all teams
  const rolesList = useMemo(() => {
    const roles = new Set<string>()
    teams.forEach((team) => {
      team.members.forEach((member) => {
        member.roles.forEach((role) => {
          roles.add(role)
        })
      })
    })
    return Array.from(roles)
  }, [teams])

  //   create array of all roles for selected teams
  const selectedTeamsRoles = useMemo(() => {
    const roles: string[] = []
    teams.forEach((team) => {
      if (selectedTeams.includes(team.name)) {
        team.members.forEach((member) => {
          member.roles.forEach((role) => {
            if (!roles.includes(role)) {
              roles.push(role)
            }
          })
        })
      }
    })
    return roles
  }, [teams, selectedTeams])

  // only show selected users in the user details panel
  const selectedUsersArray = useMemo(() => {
    return userList.filter((user) => selectedUsers.includes(user.name))
  }, [userList, selectedUsers])

  // HANDLERS

  // UPDATE TEAMS (MULTIPLE) 2
  const handleUpdateTeams = async (teams: Team[] = [], config: UpdateTeamsConfig = {}) => {
    // const { noToast = false, noOpt = false, noInvalidate = false } = config || {}
    // filter out duplicate team names
    teams = teams.filter((team, index, self) => {
      return index === self.findIndex((t) => t.name === team.name)
    })

    try {
      await updateTeams({
        projectName,
        teams,
        ...config,
      }).unwrap()
      return true
    } catch {
      return false
    }
  }

  // CREATE TEAM
  // keepOpen: leave the create dialog open for the next team. Resolves true once created.
  const handleNewTeam = async (team: Team, config?: UpdateTeamsConfig) => {
    const { noToast = false, keepOpen = false } = config || {}
    const { name } = team

    // check if name is already taken
    if (teams.some((team) => team.name.toLowerCase() === name.toLowerCase())) {
      toast.warning('Team name already taken')
      return false
    }

    const created = await handleUpdateTeams([team], config)
    if (!created) {
      toast.error(`Failed to create ${name}`)
      return false
    }

    // Success
    if (!keepOpen) {
      setCreateTeamOpen(false)
      setSelectedTeams([name])
    }
    !noToast && toast.success(`Created ${name}`)
    return true
  }

  // HANDLE DELETE TEAMS
  const handleDeleteTeams = async (names: string[] = [], config?: UpdateTeamsConfig) => {
    const { noToast = false } = config || {}
    if (!noToast) toastId.current = toast.info('Deleting teams...')
    setSelectedUsers([])
    let i = 0
    for (const teamName of names) {
      try {
        await deleteTeam({ projectName, teamName }).unwrap()
        !noToast &&
          toast.update(toastId.current, {
            render: `Deleted team: ${teamName}`,
            type: toast.TYPE.SUCCESS,
          })
        setSelectedTeams((teams) => (teams || []).filter((t) => t !== teamName))
        i += 1
      } catch {
        toast.error(`Unable to delete team: ${teamName}`)
      }
    }
    !noToast &&
      toast.update(toastId.current, { render: `Deleted ${i} teams(s)`, type: toast.TYPE.SUCCESS })
  }

  // HANDLE RENAME TEAM
  const handleRenameTeam = async (oldName: string, newName: string) => {
    // check it's not the oldName
    if (oldName === newName || !newName) return

    // check if name is already taken
    if (teams.some((team) => team.name.toLowerCase() === newName.toLowerCase())) {
      toast.warning('Team name already taken')
      return
    }

    const oldTeam = teams.find((team) => team.name === oldName)
    if (!oldTeam) return

    const newTeam = {
      members: oldTeam.members,
      name: newName,
    }

    try {
      setIsUpdating(true)
      // first create duplicate team with new name (never delete the old team if that failed)
      const created = await handleNewTeam(newTeam, {
        noToast: true,
        noOpt: true,
        noInvalidate: true,
      })
      if (!created) throw new Error('Failed to create the renamed team')
      // then delete old team
      await handleDeleteTeams([oldName], { noToast: true, noOpt: true })

      toast.success(`Renamed team: ${oldName} to ${newName}`)
    } catch {
      toast.error(`Unable to rename team: ${oldName}`)
    }
    setIsUpdating(false)
  }

  const toastId = useRef<Id>('')
  // DELETE TEAM
  const onDelete = async (names = selectedTeams) => {
    confirmDelete({
      label: `${names.length} team(s)`,
      accept: async () => await handleDeleteTeams(names),
      showToasts: false,
    })
  }

  // check if duplicate team name is valid
  const isDuplicateTeamNameValid = useMemo(() => {
    return (
      duplicateTeamName &&
      !teams.some((team) => team.name.toLowerCase() === duplicateTeamName.toLowerCase())
    )
  }, [duplicateTeamName, teams])

  // DUPLICATE TEAM
  const onDuplicate = async (e: FormEvent, name: string) => {
    e.preventDefault()

    // get selected team
    const selectedTeam = teams.find((team) => team.name === selectedTeams[0])

    if (!selectedTeam) return

    // copy selected team with new name
    const newTeam = {
      name,
      members: selectedTeam.members,
    }

    // create new team
    handleNewTeam(newTeam)

    // create new team with same users
    setDuplicateTeamNameVisible(false)
    setDuplicateTeamName('')
  }

  const onCancelDuplicate = () => {
    setDuplicateTeamNameVisible(false)
    setDuplicateTeamName('')
  }

  const isLoading = isLoadingUsers || isLoadingTeams || isUpdating

  const pageTitle = projectName ? `Teams • ${projectName}` : 'Teams • AYON'

  return (
    <>
      <DocumentTitle title={pageTitle} />
      <Dialog
        isOpen={duplicateTeamNameVisible}
        onClose={onCancelDuplicate}
        header={<span>Duplicate team - {selectedTeams[0]}</span>}
        style={{ minWidth: 300 }}
        size="sm"
      >
        <form onSubmit={(e) => onDuplicate(e, duplicateTeamName)}>
          <InputText
            id="name"
            value={duplicateTeamName}
            onChange={(e) => setDuplicateTeamName(e.target.value)}
            autoFocus
            placeholder="New team name..."
            style={{ width: '100%' }}
          />
          <span style={{ height: 18, display: 'block' }}>
            {duplicateTeamName && !isDuplicateTeamNameValid && 'Team name already taken'}
          </span>
          <SaveButton
            label="Create"
            type="submit"
            active={!!isDuplicateTeamNameValid}
            style={{
              marginLeft: 'auto',
            }}
          />
        </form>
      </Dialog>
      <ProjectManagerPageLayout
        projectList={projectList}
        toolbar={
          <>
            {!isUser && (
              <>
                <Button
                  icon={'group_add'}
                  label="Add new team"
                  onClick={() => setCreateTeamOpen(true)}
                  style={{ width: 200 }}
                />
                <SearchInput
                  style={{ width: '200px' }}
                  placeholder="Filter users"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <InputSwitch
                  checked={showTeamUsersOnly}
                  onChange={() => setShowTeamUsersOnly(!showTeamUsersOnly)}
                />
                Hide other team members
                <Spacer />
              </>
            )}
          </>
        }
      >
        <Section
          style={{
            flexDirection: 'row',
          }}
        >
          <TeamList
            teams={teams}
            selection={selectedTeams}
            isLoading={isLoadingTeams}
            onSelect={(teams) => setSelectedTeams(teams)}
            styleSection={{ height: '100%', flex: 0.4 }}
            onDelete={onDelete}
            onDuplicate={() => setDuplicateTeamNameVisible(true)}
            onNewTeam={() => setCreateTeamOpen(true)}
          />
          <UserListTeams
            selectedUsers={selectedUsers}
            onSelectUsers={(users) => setSelectedUsers(users)}
            userList={searchedUsers}
            isLoading={isLoading}
            selectedTeams={selectedTeams}
            onShowAllUsers={() => setShowTeamUsersOnly(!showTeamUsersOnly)}
            showAllUsers={showTeamUsersOnly}
            teams={teams}
            onUpdateTeams={(teams) => handleUpdateTeams(teams, { noInvalidate: true })}
          />
          {!isUser && (
            <SectionStyled>
              <TeamUsersDetails
                users={selectedUsersArray}
                teams={teams}
                selectedTeams={selectedTeams}
                rolesList={rolesList}
                onUpdateTeams={(teams) => handleUpdateTeams(teams, { noInvalidate: true })}
                isFetching={isUpdating || isLoading}
              />
              <TeamDetails
                teams={teams}
                selectedTeams={selectedTeams}
                onUpdateTeams={(teams) => handleUpdateTeams(teams, { noInvalidate: true })}
                roles={selectedTeamsRoles}
                onRenameTeam={(v: string) => handleRenameTeam(selectedTeams[0], v)}
              />
            </SectionStyled>
          )}
          {createTeamOpen && (
            <CreateNewTeam
              onClose={() => setCreateTeamOpen(false)}
              users={filteredUserList}
              {...{ selectedTeams, isLoading, rolesList }}
              onCreate={handleNewTeam}
              isUpdating={isUpdatingTeams}
            />
          )}
        </Section>
      </ProjectManagerPageLayout>
    </>
  )
}

export default TeamsPage
