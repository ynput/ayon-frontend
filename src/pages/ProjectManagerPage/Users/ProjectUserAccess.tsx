import { toast } from 'react-toastify'
import { useSelector } from 'react-redux'
import { useEffect, useMemo, useRef, useState } from 'react'
import { StringParam, useQueryParam } from 'use-query-params'
import { $Any } from '@types'
import { Button } from '@ynput/ayon-react-components'
import Shortcuts from '@containers/Shortcuts'
import ProjectsList from '@containers/ProjectsList/ProjectsList'
import { useShortcutsContext } from '@context'
import useUserProjectPermissions from '@hooks/useUserProjectPermissions'
import {
  useGetUsersQuery,
  useGetStudioAccessGroupsQuery,
  useGetProjectsTeamsQuery,
  useListProjectsQuery,
  type UserNode,
} from '@shared/api'
import { TableListHeader, type TableListHeaderItem } from '@shared/components/TableListHeader'
import type { FilterFieldType } from '@shared/components/SearchFilter/useBuildFilterOptions'
import EmptyPlaceholder, {
  EmptyPlaceholderFlex,
  EmptyPlaceholderFlexWrapper,
} from '@shared/components/EmptyPlaceholder'
import { Splitter, SplitterPanel } from '@shared/components/Splitter'
import { parseProjectFolderRowId } from '@shared/containers/ProjectsTable'
import type { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
import { RowsFilter, useRowsFilter } from '@shared/containers/RowsFilter'
import { Container } from '@shared/containers/SimpleTable'
import {
  getAttribFilterValues,
  hasFolderFilter,
  matchesFolderFilter,
} from '@shared/containers/Slicer/util/hierarchyFilter'
import { useViewsContext, useViewsState } from '@shared/containers/Views'
import { useGlobalContext, usePowerpack } from '@shared/context'
import { WithViews } from '@/hoc/WithViews'

import ProjectManagerPageLayout from '../ProjectManagerPageLayout'
import {
  canAllEditUsers,
  getAccessFilterOptions,
  getAccessGroupUsers,
  getErrorInfo,
  getUserAccessGroups,
  getUserTeams,
  mapUsersByAccessGroups,
  matchesUserSearch,
  pickFilter,
  withUsers,
} from './mappers'
import { SelectedAccessGroupUsers, SelectionStatus } from './types'
import { useUserPreferencesExpandedPanels, useProjectAccessGroupData } from './hooks'
import ProjectUserAccessUserList from './ProjectUserAccessUserList'
import ProjectUserAccessGroupUserList from './ProjectUserAccessGroupUserList'
import ProjectUserAccessAssignDialog from './ProjectUserAccessAssignDialog'
import ProjectUserAccessAccessGroupPanel from './ProjectUserAccessAccessGroupPanel'
import { AccessGroupsWrapper } from './ProjectUserAccess.styled'

interface ProjectAccessViewSettings {
  usersFilter?: QueryFilter
  accessGroupsFilter?: QueryFilter
}

const NO_FILTER: QueryFilter = { conditions: [] }

const USER_FILTER_TYPES: FilterFieldType[] = ['attributes']
// the User filter is about these: it finds a user by name, full name and email
const USER_IDENTITY_ATTRIBUTES = ['fullName', 'email', 'avatarUrl']
const NONE: never[] = []

interface ProjectUserAccessProps {
  // the project of the url
  projectName?: string
  onNewProject?: () => void
}

const ProjectUserAccess = ({ projectName, onNewProject }: ProjectUserAccessProps) => {
  const { data: accessGroupList = [], error } = useGetStudioAccessGroupsQuery()

  // PROJECTS
  // the selected rows of the projects list, which can have project folders
  const [selectedRows, setSelectedRows] = useState<string[]>(projectName ? [projectName] : [])
  const [, setProjectParam] = useQueryParam('project', StringParam)

  // a project picked elsewhere: a project that was just created
  useEffect(() => {
    if (projectName) {
      setSelectedRows((rows) => (rows.includes(projectName) ? rows : [projectName]))
    }
  }, [projectName])

  const handleSelectProjects = (rows: string[]) => {
    setSelectedRows(rows)
    // the other tabs show one project
    const names = rows.filter((id) => !parseProjectFolderRowId(id))
    if (names.length && !names.includes(projectName ?? '')) setProjectParam(names[0])
  }

  // include skeleton (planning) projects, the global project list leaves them out
  const { data: projects = [], isLoading: isLoadingProjects } = useListProjectsQuery({
    skeleton: true,
  })
  const selectedProjects = useMemo(
    () => selectedRows.filter((id) => projects.some(({ name }) => name === id)),
    [selectedRows, projects],
  )

  const {
    isLoading: isLoadingAccessGroupsData,
    users: projectUsers,
    removeUserAccessGroup,
    updateUserAccessGroups,
  } = useProjectAccessGroupData(selectedProjects)

  const [expandedAccessGroups, setExpandedAccessGroups] = useUserPreferencesExpandedPanels()
  const handleToggleExpandedAccessGroup = (accessGroupName: string, value: boolean) =>
    setExpandedAccessGroups({ ...expandedAccessGroups, [accessGroupName]: value })

  // USERS
  const selfName = useSelector((state: $Any) => state.user.name)
  const {
    data: userList = [],
    isLoading: isLoadingUsers,
    isError: usersFetchError,
  } = useGetUsersQuery({ selfName })

  const users = useMemo(
    () =>
      (userList as UserNode[]).filter(
        (user) => !user.isAdmin && !user.isManager && user.active && !user.isService,
      ),
    [userList],
  )
  const mappedUsers = mapUsersByAccessGroups(projectUsers)

  const [actionedUsers, setActionedUsers] = useState<string[]>([])
  const [showDialog, setShowDialog] = useState<boolean>(false)
  const [selectedAccessGroupUsers, setSelectedAccessGroupUsers] =
    useState<SelectedAccessGroupUsers>({ users: [] })

  const { setDisabled } = useShortcutsContext()
  const isUser = useSelector((state: $Any) => state.user.data.isUser)
  const { isLoading: permissionsLoading, permissions: userPermissions } =
    useUserProjectPermissions(isUser)

  // SEARCH AND FILTERS: each table has its own, the view keeps the filters
  const { isLoadingViews } = useViewsContext()
  const [usersSearch, setUsersSearch] = useState<string>()
  const [groupsSearch, setGroupsSearch] = useState<string>()
  const [usersFilter, setUsersFilter] = useViewsState<ProjectAccessViewSettings, 'usersFilter'>(
    'usersFilter',
  )
  const [groupsFilter, setGroupsFilter] = useViewsState<
    ProjectAccessViewSettings,
    'accessGroupsFilter'
  >('accessGroupsFilter')

  // the teams of the selected projects
  const { data: projectsTeams } = useGetProjectsTeamsQuery(
    { projects: selectedProjects },
    // the Teams tab saves without invalidating the teams
    { skip: !selectedProjects.length, refetchOnMountOrArgChange: true },
  )
  const userTeams = useMemo(() => getUserTeams(projectsTeams), [projectsTeams])
  const { attributes } = useGlobalContext()
  const userAttributes = useMemo(
    () =>
      attributes.filter(
        ({ name, scope }) => scope?.includes('user') && !USER_IDENTITY_ATTRIBUTES.includes(name),
      ),
    [attributes],
  )
  // the filter suggests the attribute values of every user
  const userFilterRows = useMemo(
    () => users.map(({ attrib }) => ({ data: { attrib: attrib as Record<string, unknown> } })),
    [users],
  )

  const { powerLicense } = usePowerpack()
  const filterOptions = useMemo(() => {
    const teams = Object.values(projectsTeams ?? {}).flat()
    return getAccessFilterOptions({
      users,
      accessGroups: accessGroupList.map(({ name }) => name),
      teams: [...new Set(teams.map(({ name }) => name))].sort((a, b) => a.localeCompare(b)),
      power: powerLicense,
    })
  }, [users, accessGroupList, projectsTeams, powerLicense])
  const usersFilterBar = useRowsFilter({
    id: 'users-filter',
    label: 'Filter users',
    filter: usersFilter,
    onChange: (filter) => setUsersFilter(filter ?? NO_FILTER),
  })
  const groupsFilterBar = useRowsFilter({
    id: 'access-groups-filter',
    label: 'Filter access groups',
    filter: groupsFilter,
    onChange: (filter) => setGroupsFilter(filter ?? NO_FILTER),
  })

  const shownUsers = getUserAccessGroups(
    users.filter((user) => matchesUserSearch(user, usersSearch)),
    selectedProjects,
    //@ts-ignore
    projectUsers,
  ).filter(({ name, attrib, assignedAccessGroups }) =>
    matchesFolderFilter(usersFilter ?? NO_FILTER, {
      ...getAttribFilterValues(attrib as Record<string, unknown>),
      user: name,
      team: [...(userTeams.get(name) ?? [])],
      accessGroup: assignedAccessGroups.map(({ accessGroup }) => accessGroup),
    }),
  )

  // the groups that the filter leaves are the ones access can be given to
  const filteredAccessGroups = accessGroupList.filter(({ name }: { name: string }) =>
    matchesFolderFilter(pickFilter(groupsFilter, 'accessGroup'), { accessGroup: name }),
  )
  const membersFilter = pickFilter(groupsFilter, 'user')
  const shownAccessGroups = filteredAccessGroups.flatMap(({ name }: { name: string }) => {
    const members = users.filter(
      (user) =>
        mappedUsers[name]?.includes(user.name) &&
        matchesFolderFilter(membersFilter, { user: user.name }),
    )
    // the search finds a group by its name, or by the people in it
    const isGroupFound =
      !groupsSearch || name.toLowerCase().includes(groupsSearch.trim().toLowerCase())
    const shownMembers = isGroupFound
      ? members
      : members.filter((user) => matchesUserSearch(user, groupsSearch))
    const needsMembers = !isGroupFound || hasFolderFilter(membersFilter)
    if (needsMembers && !shownMembers.length) return []
    return [{ name, members: shownMembers, isFoundByMember: !isGroupFound }]
  })

  // the actions leave out the selected users that a search or filter hides
  const { accessGroup: selectedAccessGroup } = selectedAccessGroupUsers
  const visibleUsers: { name: string }[] =
    selectedAccessGroup === undefined
      ? shownUsers
      : shownAccessGroups.find(({ name }) => name === selectedAccessGroup)?.members ?? []
  const selectedUsers = selectedAccessGroupUsers.users.filter((name) =>
    visibleUsers.some((user) => user.name === name),
  )

  const hasEditRightsOnProject =
    permissionsLoading ||
    (selectedProjects.length > 0 && canAllEditUsers(selectedProjects, userPermissions))
  const canActOnSelection = hasEditRightsOnProject && selectedUsers.length > 0
  const canRemoveSelection = canActOnSelection && selectedAccessGroup !== undefined

  // ACTIONS
  const resetSelectedUsers = () => setSelectedAccessGroupUsers({ users: [] })

  const onSave = async (users: string[], changes: $Any) => {
    const errorMessage = await updateUserAccessGroups(users, changes)
    if (errorMessage) {
      toast.error(errorMessage)
    } else {
      toast.success('Access added')
    }
    resetSelectedUsers()
  }

  const handleAdd = (users: string[]) => {
    setActionedUsers(users)
    if (filteredAccessGroups.length == 1) {
      onSave(users, [{ name: filteredAccessGroups[0].name, status: SelectionStatus.All }])

      return
    }

    setShowDialog(true)
  }

  const handleRemove = async (users: string[], accessGroup?: string) => {
    await removeUserAccessGroup(users, accessGroup)
    toast.success('Access removed')
    resetSelectedUsers()
  }

  // a row's own button acts on the selection when the row is in it
  const handleRowAdd = (user: string, accessGroup?: string) => {
    const isSelected = accessGroup === selectedAccessGroup && selectedUsers.includes(user)
    if (!isSelected) setSelectedAccessGroupUsers({ accessGroup, users: [user] })
    handleAdd(isSelected ? selectedUsers : [user])
  }

  const getMenuItems = (user: string, accessGroup?: string) => {
    // a right-clicked user outside the selection is acted on alone, without selecting it
    const isSelected = accessGroup === selectedAccessGroup && selectedUsers.includes(user)
    const users = isSelected ? selectedUsers : [user]

    const items = [
      {
        id: 'add',
        icon: 'add',
        label: 'Add access',
        command: () => handleAdd(users),
      },
      {
        id: 'remove',
        icon: 'remove',
        label: 'Remove access',
        command: () => handleRemove(users, accessGroup),
      },
      {
        id: 'remove_all',
        icon: 'remove_moderator',
        label: 'Remove all access',
        command: () => handleRemove(users),
      },
      {
        id: 'filter_by_user',
        icon: 'person',
        label: 'Filter by user',
        // filters the table that the menu is in
        command: () =>
          accessGroup === undefined
            ? setUsersFilter(withUsers(usersFilter, users))
            : setGroupsFilter(withUsers(groupsFilter, users)),
      },
    ]
    return accessGroup === undefined ? items.filter((item) => item.id !== 'remove') : items
  }

  useEffect(() => {
    setDisabled(['a+a'])
    return () => {
      setDisabled([])
    }
  }, [])

  // the shortcuts are registered once, their actions are the ones of the last render
  const shortcutActions = useRef({ add: () => {}, remove: () => {} })
  shortcutActions.current = {
    add: () => canActOnSelection && handleAdd(selectedUsers),
    remove: () => canRemoveSelection && handleRemove(selectedUsers, selectedAccessGroup),
  }
  const shortcuts = useMemo(
    () => [
      { key: 'a', action: () => shortcutActions.current.add() },
      { key: 'r', action: () => shortcutActions.current.remove() },
    ],
    [],
  )

  // a group nobody is in starts collapsed, so the groups with people stay in view
  const isGroupExpanded = ({ name, members }: { name: string; members: unknown[] }) =>
    expandedAccessGroups[name] ?? members.length > 0
  // only the groups with people count, unless there are none
  const groupsWithMembers = shownAccessGroups.filter(({ members }) => members.length)
  const allExpanded = (groupsWithMembers.length ? groupsWithMembers : shownAccessGroups).every(
    isGroupExpanded,
  )

  // the menu items of each table act on the users selected in it
  const getAddItem = (enabled: boolean): TableListHeaderItem => ({
    id: 'add-access',
    label: 'Add access',
    icon: 'add',
    shortcut: 'A',
    disabled: !enabled,
    onClick: () => handleAdd(selectedUsers),
  })
  const usersMenuItems: TableListHeaderItem[] = [
    { ...usersFilterBar.menuItem, isPinned: true },
    getAddItem(canActOnSelection && selectedAccessGroup === undefined),
  ]
  const groupsMenuItems: TableListHeaderItem[] = [
    { ...groupsFilterBar.menuItem, isPinned: true },
    {
      id: 'toggle-expand-all',
      label: allExpanded ? 'Collapse all' : 'Expand all',
      icon: allExpanded ? 'collapse_all' : 'expand_all',
      isPinned: true,
      disabled: !shownAccessGroups.length,
      onClick: () =>
        setExpandedAccessGroups({
          ...expandedAccessGroups,
          ...Object.fromEntries(shownAccessGroups.map(({ name }) => [name, !allExpanded])),
        }),
    },
    getAddItem(canRemoveSelection),
    {
      id: 'remove-access',
      label: 'Remove access',
      icon: 'remove',
      shortcut: 'R',
      disabled: !canRemoveSelection,
      onClick: () => handleRemove(selectedUsers, selectedAccessGroup),
    },
  ]

  const isLoading =
    permissionsLoading ||
    isLoadingUsers ||
    isLoadingProjects ||
    isLoadingAccessGroupsData ||
    isLoadingViews
  const errorInfo = isLoading
    ? null
    : getErrorInfo(usersFetchError, projects, selectedProjects, userPermissions)

  const usersContent = (
    <Container>
      <TableListHeader
        title="All users"
        searchLabel="Search users"
        search={usersSearch}
        onSearch={setUsersSearch}
        searchPasteList
        menuItems={usersMenuItems}
      />
      {usersFilterBar.showFilter && (
        <RowsFilter
          ref={usersFilterBar.filterRef}
          compact={false}
          projectName={selectedProjects[0] ?? ''}
          scope="user"
          filterTypes={USER_FILTER_TYPES}
          rows={userFilterRows}
          attributes={userAttributes}
          extraOptions={filterOptions.users}
          filter={usersFilter}
          onChange={usersFilterBar.onFilterChange}
        />
      )}
      <ProjectUserAccessUserList
        selectedUsers={selectedAccessGroup === undefined ? selectedUsers : []}
        tableList={shownUsers}
        isLoading={isLoading}
        readOnly={!hasEditRightsOnProject}
        addButtonDisabled={!selectedProjects.length}
        getMenuItems={(user) => getMenuItems(user)}
        onAdd={(user) => handleRowAdd(user)}
        onSelectUsers={(users) => setSelectedAccessGroupUsers({ users })}
      />
    </Container>
  )

  const accessGroupsContent = (
    <Container>
      <TableListHeader
        title="Access groups"
        searchLabel="Search access groups"
        search={groupsSearch}
        onSearch={setGroupsSearch}
        menuItems={groupsMenuItems}
      />
      {groupsFilterBar.showFilter && (
        <RowsFilter
          ref={groupsFilterBar.filterRef}
          projectName=""
          scope="user"
          filterTypes={NONE}
          rows={NONE}
          attributes={NONE}
          extraOptions={filterOptions.accessGroups}
          filter={groupsFilter}
          onChange={groupsFilterBar.onFilterChange}
        />
      )}
      <AccessGroupsWrapper>
        {!isLoading &&
          shownAccessGroups.map(({ name: accessGroup, members, isFoundByMember }) => (
            <ProjectUserAccessAccessGroupPanel
              key={`panel-${accessGroup}`}
              header={accessGroup}
              count={members.length}
              isExpanded={isFoundByMember || isGroupExpanded({ name: accessGroup, members })}
              onToggleExpand={(value: boolean) => {
                handleToggleExpandedAccessGroup(accessGroup, value)
              }}
            >
              <ProjectUserAccessGroupUserList
                accessGroup={accessGroup}
                users={members}
                selectedUsers={getAccessGroupUsers(selectedAccessGroupUsers, accessGroup)}
                readOnly={!hasEditRightsOnProject}
                showAddMoreButton={filteredAccessGroups.length > 1}
                addButtonDisabled={!selectedProjects.length}
                getMenuItems={(user) => getMenuItems(user, accessGroup)}
                onSelectUsers={(users) => setSelectedAccessGroupUsers({ accessGroup, users })}
                onAdd={(user) => handleRowAdd(user, accessGroup)}
                onRemove={(user) => handleRemove([user], accessGroup)}
              />
            </ProjectUserAccessAccessGroupPanel>
          ))}
        {!isLoading && !!accessGroupList.length && !shownAccessGroups.length && (
          <EmptyPlaceholder
            className="compact"
            icon="filter_alt_off"
            message="No access groups found"
          >
            {hasFolderFilter(groupsFilter) && (
              <Button
                label="Clear filter"
                onClick={() => groupsFilterBar.onFilterChange(undefined)}
              />
            )}
          </EmptyPlaceholder>
        )}
      </AccessGroupsWrapper>
      {error && <EmptyPlaceholder error={error} />}
    </Container>
  )

  return (
    <ProjectManagerPageLayout
      projectList={
        <ProjectsList
          selection={selectedRows}
          onSelect={handleSelectProjects}
          onNewProject={onNewProject}
          multiSelect
          showPlanning
        />
      }
    >
      <Shortcuts
        // @ts-ignore
        shortcuts={shortcuts}
      />
      {errorInfo ? (
        <EmptyPlaceholderFlexWrapper>
          <EmptyPlaceholderFlex message={errorInfo.message} icon={errorInfo.icon}>
            {errorInfo.details && <span style={{ textAlign: 'center' }}>{errorInfo.details}</span>}
          </EmptyPlaceholderFlex>
        </EmptyPlaceholderFlexWrapper>
      ) : (
        <Splitter
          style={{ width: '100%', height: '100%', overflow: 'hidden' }}
          stateKey="project-access-splitter"
          stateStorage="local"
        >
          <SplitterPanel size={60} style={{ display: 'flex', minWidth: 250 }}>
            {usersContent}
          </SplitterPanel>
          <SplitterPanel size={40} style={{ display: 'flex', minWidth: 250 }}>
            {accessGroupsContent}
          </SplitterPanel>
        </Splitter>
      )}

      {showDialog && (
        <ProjectUserAccessAssignDialog
          users={actionedUsers}
          // @ts-ignore
          projectUsers={projectUsers}
          userAccessGroups={mappedUsers}
          accessGroups={filteredAccessGroups.map((item) => ({ ...item, selected: false }))}
          onSave={onSave}
          onClose={() => setShowDialog(false)}
        />
      )}
    </ProjectManagerPageLayout>
  )
}

// studio wide views: the page can show several projects at once
const ProjectUserAccessWithViews = (props: ProjectUserAccessProps) => (
  <WithViews viewType="projectAccess">
    <ProjectUserAccess {...props} />
  </WithViews>
)

export default ProjectUserAccessWithViews
