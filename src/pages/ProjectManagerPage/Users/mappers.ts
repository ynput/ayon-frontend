import type { AccessGroupUsers, ListingError, SelectedAccessGroupUsers } from './types'
import { SelectionStatus } from './types'
import type { Option } from '@ynput/ayon-react-components'
import type { ListProjectsItemModel, TeamListItemModel, UserNode } from '@shared/api'
import { UserPermissions, UserPermissionsEntity } from '@hooks/useUserProjectPermissions'
import { $Any } from '@types'
import type {
  QueryCondition,
  QueryFilter,
} from '@shared/containers/ProjectTreeTable/types/operations'
import { matchSearchQuery, parseSearchQuery } from '@shared/util/searchTerms'
import type { GetProjectsUsersApiResponse, ProjectUserData } from '@shared/api'

// Safe Set helpers – avoid relying on nonstandard Set.prototype methods
const setIntersection = <T>(a: Set<T>, b: Set<T>): Set<T> => {
  const out = new Set<T>()
  // iterate smaller set for perf
  const [small, large] = a.size <= b.size ? [a, b] : [b, a]
  for (const v of small) if (large.has(v)) out.add(v)
  return out
}

const setDifference = <T>(a: Set<T>, b: Set<T>): Set<T> => {
  const out = new Set<T>()
  for (const v of a) if (!b.has(v)) out.add(v)
  return out
}

const getAllProjectUsers = (groupedUsers: AccessGroupUsers): string[] => {
  let allUsers: string[] = []
  for (const [_, users] of Object.entries(groupedUsers)) {
    allUsers.push(...users)
  }

  return [...new Set(allUsers)]
}

const mapUsersByAccessGroups = (
  response: GetProjectsUsersApiResponse | undefined,
): AccessGroupUsers => {
  if (!response) {
    return {}
  }

  const groupedUsers: { [key: string]: string[] } = {}
  for (const [_, projectData] of Object.entries(response)) {
    for (const [user, acessGroupsList] of Object.entries(projectData)) {
      // @ts-ignore
      for (const accessGroup of acessGroupsList) {
        if (groupedUsers[accessGroup] === undefined) {
          groupedUsers[accessGroup] = []
        }
        if (groupedUsers[accessGroup].includes(user)) {
          continue
        }
        groupedUsers[accessGroup].push(user)
      }
    }
  }

  return groupedUsers
}

const getAccessGroupUsers = (
  selectedAccessGroupUsers: SelectedAccessGroupUsers,
  accessGroup?: string,
): string[] => {
  if (!selectedAccessGroupUsers || !accessGroup) {
    return []
  }
  return selectedAccessGroupUsers.accessGroup === accessGroup ? selectedAccessGroupUsers.users : []
}

const canAllEditUsers = (projects: string[], userPermissions?: UserPermissions) => {
  for (const project of projects) {
    if (!userPermissions?.canEdit(UserPermissionsEntity.access, project)) {
      return false
    }
  }

  return true
}

const mapInitialAccessGroupStates = (
  accessGroups: $Any[],
  users: string[],
  projectUsers: ProjectUserData,
  userAccessGroups: AccessGroupUsers,
) => {
  const getStatus = (agName: string, users: string[], accessGroupUsers: string[]) => {
    const usersSet = new Set(users)
    const accessGroupUsersSet = new Set(accessGroupUsers)
    const intersection = setIntersection(usersSet, accessGroupUsersSet)
    const diff = setDifference(usersSet, accessGroupUsersSet)

    // No users in ag users
    if (intersection.size == 0) {
      return SelectionStatus.None
    }

    //All users / some users in ag users
    if (diff.size > 0) {
      return SelectionStatus.Mixed
    }

    for (const project in projectUsers) {
      for (const user of users) {
        if (!projectUsers[project][user]?.includes(agName)) {
          return SelectionStatus.Mixed
        }
      }
    }

    return SelectionStatus.All
  }

  const data: $Any = {}
  accessGroups.map((ag) => {
    if (userAccessGroups[ag.name] === undefined) {
      data[ag.name] = SelectionStatus.None
    } else {
      data[ag.name] = getStatus(ag.name, users, userAccessGroups[ag.name])
    }
  })

  return data
}

const getErrorInfo = (
  usersFetchError: boolean,
  projects: ListProjectsItemModel[],
  selectedProjects: string[],
  userPermissions?: UserPermissions,
): ListingError | null => {
  if (usersFetchError) {
    return {
      icon: 'admin_panel_settings',
      message: 'Missing Users permissions',
      details:
        'Project user permissions are missing. Ensure "List all users" permission is enabled on the studio level access group.',
    }
  }
  if (selectedProjects.length == 0) {
    return {
      icon: 'list',
      message: 'Select an active project to manage users its access groups',
    }
  }

  for (const project of selectedProjects) {
    if (!projects.find(({ name }) => name === project)?.active) {
      return {
        icon: 'list',
        message: 'Project disabled',
        details: 'Select an active project to manage users its access groups',
      }
    }

    if (
      !userPermissions?.canView(UserPermissionsEntity.access, project) &&
      !userPermissions?.canView(UserPermissionsEntity.access, project)
    ) {
      return {
        icon: 'person',
        message: 'Missing permissions',
        details: "You don't have permission to manage this project's users",
      }
    }
  }

  return null
}
const getUserAccessGroups = (
  users: UserNode[],
  selectedProjects: string[],
  projectUsersData?: ProjectUserData,
) => {
  const getAssignedAccessGroups = (projects: string[], userName: string) => {
    if (!projectUsersData) {
      return []
    }

    let accessGroupsList = []
    for (const project of projects) {
      accessGroupsList.push(...(projectUsersData?.[project]?.[userName] || []))
    }

    return Array.from(new Set(accessGroupsList))
  }

  const assignedInAllProjects = (userName: string, projects: string[], accessGroup: string) => {
    for (const project of projects) {
      if (
        !projectUsersData?.[project]?.[userName] ||
        !projectUsersData?.[project][userName]?.includes(accessGroup)
      ) {
        return false
      }
    }
    return true
  }

  const filteredUsersWithAccessGroups = users.map((user: UserNode) => {
    const assignedAccessGroups = getAssignedAccessGroups(selectedProjects, user.name)
    let assignedAccessGroupsList = assignedAccessGroups

    let weightedAccessGroupsList = []
    for (const agName of assignedAccessGroupsList) {
      weightedAccessGroupsList.push({
        accessGroup: agName,
        complete: assignedInAllProjects(user.name, selectedProjects, agName),
      })
    }
    weightedAccessGroupsList.sort((a, b) => {
      const aComplete = a.complete ? -10 : 10
      const bComplete = b.complete ? -10 : 10

      // @ts-ignore
      const nameComparison = a.accessGroup.localeCompare(b.accessGroup)
      return aComplete - bComplete + nameComparison
    })

    return { ...user, assignedAccessGroups: weightedAccessGroupsList }
  })

  return filteredUsersWithAccessGroups
}

// a user as a value of the User filter, also found by the user name and the email
const getUserFilterValue = ({ name, attrib }: $Any) => ({
  id: name,
  label: attrib?.fullName || name,
  searchTerms: [name, attrib?.email].filter(Boolean),
  img: `/api/users/${name}/avatar`,
})

/** The teams of each user in the projects */
const getUserTeams = (projectsTeams: Record<string, TeamListItemModel[]> = {}) => {
  const userTeams = new Map<string, Set<string>>()
  for (const { name, members } of Object.values(projectsTeams).flat()) {
    for (const member of members ?? []) {
      userTeams.set(member.name, (userTeams.get(member.name) ?? new Set()).add(name))
    }
  }
  return userTeams
}

const toNameValues = (names: string[]) => names.map((name) => ({ id: name, label: name }))

/** The page's own filters: `matchesFolderFilter` compares them with the rows */
const getAccessFilterOptions = ({
  users,
  accessGroups,
  teams,
  power,
}: {
  users: UserNode[]
  accessGroups: string[]
  teams: string[]
  // excluding values and matching all of them need a license, like in the other filters
  power: boolean
}) => {
  const user: Option = {
    id: 'user',
    type: 'string',
    label: 'User',
    icon: 'person',
    values: users.map(getUserFilterValue),
    allowExcludes: power,
  }
  const accessGroup: Option = {
    id: 'accessGroup',
    type: 'string',
    label: 'Access group',
    icon: 'key',
    values: toNameValues(accessGroups),
    allowExcludes: power,
  }
  // a user can have several, or none
  const list = {
    type: 'list_of_strings' as const,
    allowNoValue: true,
    operatorChangeable: power,
  }

  return {
    users: [
      user,
      { ...accessGroup, ...list },
      {
        id: 'team',
        label: 'Team',
        icon: 'groups',
        values: toNameValues(teams),
        allowExcludes: power,
        ...list,
      } as Option,
    ],
    accessGroups: [accessGroup, user],
  }
}

const isCondition = (node: QueryCondition | QueryFilter): node is QueryCondition => 'key' in node

/** The part of the filter about one field */
const pickFilter = (filter: QueryFilter | undefined, key: string): QueryFilter => ({
  operator: 'and',
  conditions: filter?.conditions?.filter((node) => isCondition(node) && node.key === key) ?? [],
})

/** The filter with its user filter replaced by one on these users */
const withUsers = (filter: QueryFilter | undefined, users: string[]): QueryFilter => ({
  operator: 'and',
  conditions: [
    ...(filter?.conditions?.filter((node) => !isCondition(node) || node.key !== 'user') ?? []),
    { key: 'user', operator: 'in', value: users },
  ],
})

const matchesUserSearch = ({ name, attrib }: $Any, search: string | undefined) =>
  matchSearchQuery(
    [attrib?.fullName, name, attrib?.email].filter(Boolean).join(' '),
    parseSearchQuery(search ?? ''),
  ).passed

export {
  canAllEditUsers,
  mapUsersByAccessGroups,
  getAllProjectUsers,
  getAccessGroupUsers,
  mapInitialAccessGroupStates,
  getErrorInfo,
  getUserAccessGroups,
  getUserTeams,
  getAccessFilterOptions,
  pickFilter,
  withUsers,
  matchesUserSearch,
}
