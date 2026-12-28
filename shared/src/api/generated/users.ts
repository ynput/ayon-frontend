import { api } from '@shared/api/base'
const injectedRtkApi = api.injectEndpoints({
  endpoints: (build) => ({
    getUserPools: build.query<GetUserPoolsApiResponse, GetUserPoolsApiArg>({
      query: () => ({ url: `/api/auth/pools` }),
    }),
    getCurrentUserProfile: build.query<
      GetCurrentUserProfileApiResponse,
      GetCurrentUserProfileApiArg
    >({
      query: () => ({ url: `/api/profile` }),
    }),
    updateCurrentUserProfile: build.mutation<
      UpdateCurrentUserProfileApiResponse,
      UpdateCurrentUserProfileApiArg
    >({
      query: (queryArg) => ({
        url: `/api/profile`,
        method: 'PATCH',
        body: queryArg.userPatchModel,
      }),
    }),
    getUserApiKeys: build.query<GetUserApiKeysApiResponse, GetUserApiKeysApiArg>({
      query: (queryArg) => ({ url: `/api/users/${queryArg.userName}/apikeys` }),
    }),
    createUserApiKey: build.mutation<CreateUserApiKeyApiResponse, CreateUserApiKeyApiArg>({
      query: (queryArg) => ({
        url: `/api/users/${queryArg.userName}/apikeys`,
        method: 'POST',
        body: queryArg.apiKeyPostModel,
      }),
    }),
    updateUserApiKey: build.mutation<UpdateUserApiKeyApiResponse, UpdateUserApiKeyApiArg>({
      query: (queryArg) => ({
        url: `/api/users/${queryArg.userName}/apikeys/${queryArg.entityId}`,
        method: 'PATCH',
        body: queryArg.apiKeyPatchModel,
      }),
    }),
    deleteUserApiKey: build.mutation<DeleteUserApiKeyApiResponse, DeleteUserApiKeyApiArg>({
      query: (queryArg) => ({
        url: `/api/users/${queryArg.userName}/apikeys/${queryArg.entityId}`,
        method: 'DELETE',
      }),
    }),
    getAvatar: build.query<GetAvatarApiResponse, GetAvatarApiArg>({
      query: (queryArg) => ({ url: `/api/users/${queryArg.userName}/avatar` }),
    }),
    uploadAvatar: build.mutation<UploadAvatarApiResponse, UploadAvatarApiArg>({
      query: (queryArg) => ({ url: `/api/users/${queryArg.userName}/avatar`, method: 'PUT' }),
    }),
    deleteAvatar: build.mutation<DeleteAvatarApiResponse, DeleteAvatarApiArg>({
      query: (queryArg) => ({ url: `/api/users/${queryArg.userName}/avatar`, method: 'DELETE' }),
    }),
    inviteUser: build.mutation<InviteUserApiResponse, InviteUserApiArg>({
      query: (queryArg) => ({
        url: `/api/users/${queryArg.userName}/invite`,
        method: 'POST',
        body: queryArg.inviteUserRequest,
      }),
    }),
    acceptInvite: build.mutation<AcceptInviteApiResponse, AcceptInviteApiArg>({
      query: (queryArg) => ({
        url: `/api/users/acceptInvite`,
        method: 'POST',
        body: queryArg.acceptInviteRequest,
      }),
    }),
    passwordResetRequest: build.mutation<
      PasswordResetRequestApiResponse,
      PasswordResetRequestApiArg
    >({
      query: (queryArg) => ({
        url: `/api/users/passwordResetRequest`,
        method: 'POST',
        body: queryArg.passwordResetRequestModel,
      }),
    }),
    passwordReset: build.mutation<PasswordResetApiResponse, PasswordResetApiArg>({
      query: (queryArg) => ({
        url: `/api/users/passwordReset`,
        method: 'POST',
        body: queryArg.passwordResetModel,
      }),
    }),
    getMyPermissions: build.query<GetMyPermissionsApiResponse, GetMyPermissionsApiArg>({
      query: () => ({ url: `/api/users/me/permissions` }),
    }),
    getMyProjectPermissions: build.query<
      GetMyProjectPermissionsApiResponse,
      GetMyProjectPermissionsApiArg
    >({
      query: (queryArg) => ({ url: `/api/users/me/permissions/${queryArg.projectName}` }),
    }),
    getUserStudioPermissions: build.query<
      GetUserStudioPermissionsApiResponse,
      GetUserStudioPermissionsApiArg
    >({
      query: (queryArg) => ({ url: `/api/users/${queryArg.userName}/permissions` }),
    }),
    getUserProjectPermissions: build.query<
      GetUserProjectPermissionsApiResponse,
      GetUserProjectPermissionsApiArg
    >({
      query: (queryArg) => ({
        url: `/api/users/${queryArg.userName}/permissions/${queryArg.projectName}`,
      }),
    }),
    getCurrentUser: build.query<GetCurrentUserApiResponse, GetCurrentUserApiArg>({
      query: () => ({ url: `/api/users/me` }),
    }),
    getUser: build.query<GetUserApiResponse, GetUserApiArg>({
      query: (queryArg) => ({ url: `/api/users/${queryArg.userName}` }),
    }),
    createUser: build.mutation<CreateUserApiResponse, CreateUserApiArg>({
      query: (queryArg) => ({
        url: `/api/users/${queryArg.userName}`,
        method: 'PUT',
        body: queryArg.newUserModel,
      }),
    }),
    deleteUser: build.mutation<DeleteUserApiResponse, DeleteUserApiArg>({
      query: (queryArg) => ({ url: `/api/users/${queryArg.userName}`, method: 'DELETE' }),
    }),
    patchUser: build.mutation<PatchUserApiResponse, PatchUserApiArg>({
      query: (queryArg) => ({
        url: `/api/users/${queryArg.userName}`,
        method: 'PATCH',
        body: queryArg.userPatchModel,
      }),
    }),
    changePassword: build.mutation<ChangePasswordApiResponse, ChangePasswordApiArg>({
      query: (queryArg) => ({
        url: `/api/users/${queryArg.userName}/password`,
        method: 'PATCH',
        body: queryArg.changePasswordRequestModel,
      }),
    }),
    checkPassword: build.mutation<CheckPasswordApiResponse, CheckPasswordApiArg>({
      query: (queryArg) => ({
        url: `/api/users/${queryArg.userName}/checkPassword`,
        method: 'POST',
        body: queryArg.checkPasswordRequestModel,
      }),
    }),
    changeUserName: build.mutation<ChangeUserNameApiResponse, ChangeUserNameApiArg>({
      query: (queryArg) => ({
        url: `/api/users/${queryArg.userName}/rename`,
        method: 'PATCH',
        body: queryArg.changeUserNameRequestModel,
      }),
    }),
    renameUser: build.mutation<RenameUserApiResponse, RenameUserApiArg>({
      query: (queryArg) => ({
        url: `/api/users/${queryArg.userName}/rename`,
        method: 'POST',
        body: queryArg.renameUserRequestModel,
      }),
    }),
    getUserSessions: build.query<GetUserSessionsApiResponse, GetUserSessionsApiArg>({
      query: (queryArg) => ({ url: `/api/users/${queryArg.userName}/sessions` }),
    }),
    deleteUserSession: build.mutation<DeleteUserSessionApiResponse, DeleteUserSessionApiArg>({
      query: (queryArg) => ({
        url: `/api/users/${queryArg.userName}/sessions/${queryArg.sessionId}`,
        method: 'DELETE',
      }),
    }),
    assignAccessGroups: build.mutation<AssignAccessGroupsApiResponse, AssignAccessGroupsApiArg>({
      query: (queryArg) => ({
        url: `/api/users/${queryArg.userName}/accessGroups`,
        method: 'PATCH',
        body: queryArg.assignAccessGroupsRequestModel,
      }),
    }),
    setFrontendPreferences: build.mutation<
      SetFrontendPreferencesApiResponse,
      SetFrontendPreferencesApiArg
    >({
      query: (queryArg) => ({
        url: `/api/users/${queryArg.userName}/frontendPreferences`,
        method: 'PATCH',
        body: queryArg.patchData,
      }),
    }),
  }),
  overrideExisting: false,
})
export { injectedRtkApi as api }
export type GetUserPoolsApiResponse = /** status 200 Successful Response */ UserPoolModel[]
export type GetUserPoolsApiArg = void
export type GetCurrentUserProfileApiResponse = /** status 200 Successful Response */ UserModel
export type GetCurrentUserProfileApiArg = void
export type UpdateCurrentUserProfileApiResponse = /** status 200 Successful Response */ any
export type UpdateCurrentUserProfileApiArg = {
  userPatchModel: UserPatchModel
}
export type GetUserApiKeysApiResponse = /** status 200 Successful Response */ ApiKeyModel[]
export type GetUserApiKeysApiArg = {
  userName: string
}
export type CreateUserApiKeyApiResponse = /** status 200 Successful Response */ any
export type CreateUserApiKeyApiArg = {
  userName: string
  apiKeyPostModel: ApiKeyPostModel
}
export type UpdateUserApiKeyApiResponse = /** status 200 Successful Response */ any
export type UpdateUserApiKeyApiArg = {
  userName: string
  entityId: string
  apiKeyPatchModel: ApiKeyPatchModel
}
export type DeleteUserApiKeyApiResponse = /** status 200 Successful Response */ any
export type DeleteUserApiKeyApiArg = {
  userName: string
  entityId: string
}
export type GetAvatarApiResponse = /** status 200 Successful Response */ any
export type GetAvatarApiArg = {
  userName: string
}
export type UploadAvatarApiResponse = /** status 200 Successful Response */ any
export type UploadAvatarApiArg = {
  userName: string
}
export type DeleteAvatarApiResponse = /** status 200 Successful Response */ any
export type DeleteAvatarApiArg = {
  userName: string
}
export type InviteUserApiResponse = /** status 200 Successful Response */ any
export type InviteUserApiArg = {
  userName: string
  inviteUserRequest: InviteUserRequest
}
export type AcceptInviteApiResponse = /** status 200 Successful Response */ LoginResponseModel
export type AcceptInviteApiArg = {
  acceptInviteRequest: AcceptInviteRequest
}
export type PasswordResetRequestApiResponse = /** status 200 Successful Response */ any
export type PasswordResetRequestApiArg = {
  passwordResetRequestModel: PasswordResetRequestModel
}
export type PasswordResetApiResponse = /** status 200 Successful Response */ LoginResponseModel
export type PasswordResetApiArg = {
  passwordResetModel: PasswordResetModel
}
export type GetMyPermissionsApiResponse = /** status 200 Successful Response */ UserPermissionsModel
export type GetMyPermissionsApiArg = void
export type GetMyProjectPermissionsApiResponse = /** status 200 Successful Response */ Permissions
export type GetMyProjectPermissionsApiArg = {
  projectName: string
}
export type GetUserStudioPermissionsApiResponse = /** status 200 Successful Response */ Permissions
export type GetUserStudioPermissionsApiArg = {
  userName: string
}
export type GetUserProjectPermissionsApiResponse = /** status 200 Successful Response */ Permissions
export type GetUserProjectPermissionsApiArg = {
  projectName: string
  userName: string
}
export type GetCurrentUserApiResponse = /** status 200 Successful Response */ UserModel
export type GetCurrentUserApiArg = void
export type GetUserApiResponse = /** status 200 Successful Response */
  | UserModel
  | {
      [key: string]: any
    }
export type GetUserApiArg = {
  userName: string
}
export type CreateUserApiResponse = /** status 200 Successful Response */ any
export type CreateUserApiArg = {
  userName: string
  newUserModel: NewUserModel
}
export type DeleteUserApiResponse = /** status 200 Successful Response */ any
export type DeleteUserApiArg = {
  userName: string
}
export type PatchUserApiResponse = /** status 200 Successful Response */ any
export type PatchUserApiArg = {
  userName: string
  userPatchModel: UserPatchModel
}
export type ChangePasswordApiResponse = /** status 200 Successful Response */ any
export type ChangePasswordApiArg = {
  userName: string
  changePasswordRequestModel: ChangePasswordRequestModel
}
export type CheckPasswordApiResponse = /** status 200 Successful Response */ any
export type CheckPasswordApiArg = {
  userName: string
  checkPasswordRequestModel: CheckPasswordRequestModel
}
export type ChangeUserNameApiResponse = /** status 200 Successful Response */ any
export type ChangeUserNameApiArg = {
  userName: string
  changeUserNameRequestModel: ChangeUserNameRequestModel
}
export type RenameUserApiResponse = /** status 200 Successful Response */ any
export type RenameUserApiArg = {
  userName: string
  renameUserRequestModel: RenameUserRequestModel
}
export type GetUserSessionsApiResponse =
  /** status 200 Successful Response */ UserSessionsResponseModel
export type GetUserSessionsApiArg = {
  userName: string
}
export type DeleteUserSessionApiResponse = /** status 200 Successful Response */ any
export type DeleteUserSessionApiArg = {
  sessionId: string
  userName: string
}
export type AssignAccessGroupsApiResponse = /** status 200 Successful Response */ any
export type AssignAccessGroupsApiArg = {
  userName: string
  assignAccessGroupsRequestModel: AssignAccessGroupsRequestModel
}
export type SetFrontendPreferencesApiResponse = /** status 200 Successful Response */ any
export type SetFrontendPreferencesApiArg = {
  userName: string
  patchData: {
    [key: string]: any
  }
}
export type UserPoolModel = {
  id: string
  label: string
  type: 'fixed' | 'metered'
  valid: boolean
  note: string
  exp: number
  max: number
  used: number
  meta?: {
    [key: string]: any
  } | null
}
export type UserModel = {
  /** Unique name of the user */
  name: string
  uiExposureLevel?: number | null
  /** Attribute values of the entity */
  attrib?: {
    [key: string]: any
  }
  data?: {
    [key: string]: any
  }
  /** Whether the entity is active */
  active?: boolean
  /** List of attributes explicitly set on the entity itself (not inherited) */
  ownAttrib?: string[]
  /** Time of creation */
  createdAt?: string
  /** Time of last update */
  updatedAt?: string
}
export type ValidationError = {
  loc: (string | number)[]
  msg: string
  type: string
  input?: any
  ctx?: object
}
export type HttpValidationError = {
  detail?: ValidationError[]
}
export type UserPatchModel = {
  /** Attribute values of the entity */
  attrib?: {
    [key: string]: any
  }
  data?: {
    [key: string]: any
  } | null
  /** Whether the entity is active */
  active?: boolean | null
}
export type ApiKeyModel = {
  id: string
  label: string
  preview: string
  created: number
  expires?: number | null
}
export type ApiKeyPostModel = {
  label: string
  key: string
  expires?: number | null
}
export type ApiKeyPatchModel = {
  label?: string | null
  expires?: number | null
}
export type InviteUserRequest = {
  message?: string | null
}
export type LoginResponseModel = {
  /** Text message, which may be displayed to the user */
  detail?: string | null
  error?: string | null
  token?: string | null
  user?: UserModel | null
  /** URL to redirect the user after login */
  redirectUrl?: string | null
}
export type AcceptInviteRequest = {
  token: string
  password?: string | null
}
export type PasswordResetRequestModel = {
  email: string
}
export type PasswordResetModel = {
  token: string
  password?: string | null
}
export type StudioManagementPermissions = {
  /** Allow users to create new projects */
  create_projects?: boolean
  /** Allow users to list all users in the studio */
  list_all_users?: boolean
}
export type ProjectManagementPermissions = {
  /** Allow users to view or edit the project anatomy */
  anatomy?: number
  /** Allow users to view or assign users to project access groups */
  access?: number
  /** Allow users to view or edit the project addon settings */
  settings?: number
  /** Allow users to delete folders that contain products, together with all their products and versions */
  force_delete?: boolean
}
export type FolderAccess = {
  access_type?: string
  /** The path of the folder to allow access to. Required for access_type 'hierarchy and 'children' */
  path?: string | null
}
export type FolderAccessList = {
  enabled?: boolean
  access_list?: FolderAccess[]
}
export type AttributeReadAccessList = {
  enabled?: boolean
  attributes?: string[]
}
export type AttributeWriteAccessList = {
  enabled?: boolean
  attributes?: string[]
  fields?: string[]
}
export type ActivitiesAccessList = {
  enabled?: boolean
  activities?: string[]
}
export type ActionsAccessList = {
  enabled?: boolean
  actions?: string[]
}
export type EntityLinksAccessList = {
  enabled?: boolean
  link_types?: string[]
}
export type EndpointsAccessList = {
  enabled?: boolean
  endpoints?: string[]
}
export type ProjectAdvancedPermissions = {
  /** If a user can access a task through the 'Assigned' permission, enabling this will also show all sibling tasks in the same folder. When disabled, only the assigned task is visible. */
  show_sibling_tasks?: boolean
}
export type Permissions = {
  studio?: StudioManagementPermissions
  project?: ProjectManagementPermissions
  /** Whitelist folders a user can create */
  create?: FolderAccessList
  /** Whitelist folders a user can read */
  read?: FolderAccessList
  /** Whitelist folders a user can update */
  update?: FolderAccessList
  /** Whitelist folders a user can publish to */
  publish?: FolderAccessList
  /** Whitelist folders a user can delete */
  delete?: FolderAccessList
  /** Whitelist attributes a user can read */
  attrib_read?: AttributeReadAccessList
  /** Whitelist attributes a user can write */
  attrib_write?: AttributeWriteAccessList
  /** Whitelist activities a user can perform */
  activities?: ActivitiesAccessList
  /** Whitelist actions a user can perform */
  actions?: ActionsAccessList
  /** Whitelist link types a user can create between entities */
  links?: EntityLinksAccessList
  /** Whitelist REST endpoints a user can access */
  endpoints?: EndpointsAccessList
  advanced?: ProjectAdvancedPermissions
}
export type UserPermissionsModel = {
  user_level?: 'admin' | 'manager' | 'user'
  /** Permissions for the studio */
  studio?: StudioManagementPermissions | null
  /** Permissions for individual projects */
  projects?: {
    [key: string]: Permissions
  } | null
}
export type NewUserModel = {
  /** Attribute values of the entity */
  attrib?: {
    [key: string]: any
  }
  data?: {
    [key: string]: any
  }
  /** Whether the entity is active */
  active?: boolean
  /** Password for the new user */
  password?: string | null
  /** API Key for the new service user */
  apiKey?: string | null
}
export type ChangePasswordRequestModel = {
  /** New password */
  password?: string | null
  /** API Key to set to a service user */
  apiKey?: string | null
}
export type CheckPasswordRequestModel = {
  password: string
}
export type ChangeUserNameRequestModel = {
  /** New user name */
  newName: string
}
export type RenameUserRequestModel = {
  /** New user name */
  name: string
}
export type LocationInfo = {
  country?: string | null
  subdivision?: string | null
  city?: string | null
}
export type AgentInfo = {
  platform?: string | null
  client?: string | null
  device?: string | null
}
export type ClientInfo = {
  ip: string
  languages?: string[]
  location?: LocationInfo | null
  agent?: AgentInfo | null
  site_id?: string | null
}
export type UserSessionModel = {
  token: string
  isService: boolean
  lastUsed: number
  clientInfo?: ClientInfo | null
  /** The session making this request */
  isCurrent?: boolean
}
export type UserSessionsResponseModel = {
  sessions: UserSessionModel[]
}
export type AccessGroupsOnProject = {
  /** Project name */
  project: string
  /** List of access groups on the project */
  accessGroups: string[]
}
export type AssignAccessGroupsRequestModel = {
  /** List of access groups to assign */
  accessGroups?: AccessGroupsOnProject[]
}
