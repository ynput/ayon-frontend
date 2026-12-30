import type { UserAttribModel, UserNode } from '@shared/api/generated'
import { parseJSONField } from '../overview'

/** A user as the users queries return it */
export interface UserListItem
  extends Omit<UserNode, 'accessGroups' | 'attrib' | 'inviteSentAt' | 'inviteAcceptedAt'> {
  self: boolean
  avatarUrl: string
  // by project
  accessGroups: Record<string, string[]>
  attrib: UserAttribModel
  inviteSentAt?: string | null
  inviteAcceptedAt?: string | null
}

export const USER_LIST_FIELDS = `
  name
  isAdmin
  isManager
  isService
  isDeveloper
  isStagingAllowed
  isGuest
  active
  userPool
  accessGroups
  defaultAccessGroups
  hasPassword
  disablePasswordLogin
  inviteSentAt
  inviteAcceptedAt
  createdAt
  updatedAt
  apiKeyPreview
  allAttrib
`

/** A user of Ynput Cloud, which nobody manages */
export const CLOUD_USER = 'CloudServiceWorker'

export const transformUserNode = (node: any, selfName?: string): UserListItem => ({
  ...node,
  self: node.name === selfName,
  avatarUrl: `/api/users/${node.name}/avatar`,
  accessGroups: node.accessGroups ? JSON.parse(node.accessGroups) : {},
  attrib: parseJSONField(node.allAttrib),
})
