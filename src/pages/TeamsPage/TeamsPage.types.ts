import type { TeamMemberModel } from '@shared/api'

// the server always sends the role fields of a member
export type TeamMember = Required<TeamMemberModel>

export interface Team {
  name: string
  members: TeamMember[]
}

// a user with the teams of the project they are on
export interface TeamUser {
  name: string
  attrib?: { fullName?: string }
  // by team name
  teams: Record<string, Pick<TeamMember, 'leader' | 'roles'>>
  teamsList: string[]
  rolesList: string[]
  leader?: boolean
  isTeamSelected?: boolean
  // the heading of the users table the user is listed under
  group?: string
  // on a team, but deleted or without access to the project
  isMissing?: boolean
  missingReason?: string
}

export interface UpdateTeamsConfig {
  noToast?: boolean
  // without the optimistic update
  noOpt?: boolean
  noInvalidate?: boolean
  // leave the create dialog open for the next team
  keepOpen?: boolean
}
