import type { UserAttribModel, UserNode } from '@shared/api'

// a user as getUsers returns it
export interface SettingsUser
  extends Omit<UserNode, 'accessGroups' | 'attrib' | 'inviteSentAt' | 'inviteAcceptedAt'> {
  self: boolean
  avatarUrl: string
  // by project
  accessGroups: Record<string, string[]>
  attrib: UserAttribModel
  inviteSentAt?: string | null
  inviteAcceptedAt?: string | null
}
