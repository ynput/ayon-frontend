import { useState, useMemo, useRef } from 'react'
import { toast, type Id } from 'react-toastify'
import { Button, Section, Toolbar } from '@ynput/ayon-react-components'
import SearchInput from '@components/SearchInput'
// Comps
import SetPasswordDialog from './SetPasswordDialog'
import RenameUserDialog from './RenameUserDialog'
// utils
import './users.scss'
import useSearchFilter from '@hooks/useSearchFilter'
import {
  useGetUsersQuery,
  useDeleteUserMutation,
  useUpdateUserMutation,
  useGetStudioAccessGroupsQuery,
  type UserAttribModel,
  type UserNode,
} from '@shared/api'
import UserDetail from './userDetail'
import UserList from './UserList'
import { Splitter, SplitterPanel } from '@shared/components/Splitter'
import { getRequestErrorString } from '@shared/util'
import { useAppSelector } from '@state/store'
import UsersOverview from './UsersOverview'
import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import NewUser from './newUser'
import NewServiceUser from './newServiceUser'
import Shortcuts from '@containers/Shortcuts'
import DeleteUserDialog from './DeleteUserDialog'
import InviteUserDialog from './InviteUserDialog'
import LicensesDialog from '@components/LicensesDialog/LicensesDialog'
import { StringParam, useQueryParam } from 'use-query-params'
import { useImportDialogContext } from '@containers/ImportDialog/context/ImportDialogProviderInstance'
import { TableExportButton } from '@shared/containers/TableExport'
import UsersExportSource from './UsersExportSource'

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

// what to show in the access column
const formatAccessGroups = (rowData: SettingsUser) => {
  const res: Record<string, { cls: string }> = {}
  // If the user is an admin, add 'admin' role
  if (rowData.isAdmin) res.admin = { cls: 'role admin' }
  // If the user is a service, add 'service' role
  else if (rowData.isService) res.service = { cls: 'role manager' }
  // If the user is a manager, add 'manager' role
  else if (rowData.isManager) res.manager = { cls: 'role manager' }
  // If no projects are selected, add default access groups
  else {
    // add all access groups
    for (const project in rowData.accessGroups) {
      const projectAG = rowData.accessGroups[project]
      for (const agName of projectAG) {
        // add to res if not already there
        if (!(agName in res)) res[agName] = { cls: 'role' }
      }
    }
  }

  // if res is empty add none
  if (!Object.keys(res).length) res.none = { cls: 'role partial' }

  return { ...rowData, accessGroups: res, accessGroupList: Object.keys(res) }
}

// stable fallback, so memos that depend on the user list don't rerun every render while loading
const EMPTY_USERS: SettingsUser[] = []

const SEARCHABLE_FIELDS = [
  'name',
  'attrib.fullName',
  'attrib.email',
  'accessGroupList',
  'hasPassword',
]

const UsersSettings = () => {
  // QUERY PARAMS STATE
  const [searchParams] = useSearchParams()
  const queryNames = searchParams.getAll('name')

  const [selectedUsers, setSelectedUsers] = useState<string[]>([])

  const toastId = useRef<Id>('')

  // set initial selected users
  useEffect(() => {
    if (queryNames.length) {
      setSelectedUsers(queryNames)
      // remove from url
      searchParams.delete('name')
      window.history.replaceState({}, '', `${window.location.pathname}?${searchParams}`)
    }
  }, [])

  // USE STATE
  const [selectedProjects] = useState(null)
  const [showNewUser, setShowNewUser] = useState(false)
  const [showNewServiceUser, setShowNewServiceUser] = useState(false)
  const [showRenameUser, setShowRenameUser] = useState(false)
  const [showDeleteUser, setShowDeleteUser] = useState(false)
  const [showInviteUser, setShowInviteUser] = useState(false)
  const [showSetPassword, setShowSetPassword] = useState(false)
  const [showLicenses, setShowLicenses] = useQueryParam('licenses', StringParam)
  const { openForContext: openImportDialog } = useImportDialogContext()

  // get user name from redux
  const selfName = useAppSelector((state) => state.user.name)
  const isAdmin = useAppSelector((state) => state.user.data.isAdmin)
  const isSelfSelected = selectedUsers.includes(selfName)

  // RTK QUERY HOOKS
  const {
    data: users = EMPTY_USERS,
    isLoading,
    isError,
    isFetching,
  } = useGetUsersQuery({
    selfName,
  })
  const isInvalid = isError || !Array.isArray(users)
  const userList: SettingsUser[] = isInvalid ? EMPTY_USERS : users
  if (isInvalid) toast.error('Unable to load users')

  // GET ACCESS GROUPS QUERY
  const { data: accessGroupsData } = useGetStudioAccessGroupsQuery()

  // MUTATION HOOK
  const [deleteUser] = useDeleteUserMutation()
  const [updateUser] = useUpdateUserMutation()

  const handleDisable = async (users: string[]) => {
    toastId.current = toast.info('Disabling users...')
    let i = 0
    for (const user of users) {
      try {
        await updateUser({
          name: user,
          patch: { active: false },
        }).unwrap()

        toast.update(toastId.current, {
          render: `Disabled user ${user}`,
          type: toast.TYPE.SUCCESS,
        })
        i += 1
      } catch {
        toast.error(`Unable to disable user: ${user}`)
      }
    }
    setShowDeleteUser(false)
    toast.update(toastId.current, { render: `Disabled ${i} user(s)`, type: toast.TYPE.SUCCESS })
  }

  const handleDelete = async (users: string[]) => {
    toastId.current = toast.info('Deleting users...')
    let i = 0
    for (const user of users) {
      try {
        await deleteUser({ userName: user }).unwrap()
        toast.update(toastId.current, {
          render: `Deleted user: ${user}`,
          type: toast.TYPE.SUCCESS,
        })
        setSelectedUsers([])
        i += 1
      } catch (error) {
        toast.error(`Unable to delete user: ${getRequestErrorString(error)}`)
      }
    }
    setShowDeleteUser(false)
    toast.update(toastId.current, { render: `Deleted ${i} user(s)`, type: toast.TYPE.SUCCESS })
  }

  const openNewUser = () => {
    setShowNewUser(true)
  }
  const openNewServiceUser = () => {
    setShowNewServiceUser(true)
  }

  // A to Z, the users query returns them the other way round. The table and its export both start
  // from this order, so rows a column sort leaves tied stay in the same order in both
  const userListWithAccessGroups = useMemo(
    () =>
      userList
        .map((user) => formatAccessGroups(user))
        .sort((a, b) => (a.name || '').localeCompare(b.name || '')),
    [userList],
  )

  const [search, setSearch, filteredData] = useSearchFilter(
    SEARCHABLE_FIELDS,
    userListWithAccessGroups,
    'users',
  )

  // keep the same array between renders: the detail panel rebuilds its form whenever it changes
  const selectedUserList = useMemo(() => {
    const selected = new Set(selectedUsers)
    return userList.filter((user) => selected.has(user.name))
  }, [userList, selectedUsers])

  const levels = useMemo(() => {
    const levels: string[] = []
    selectedUserList.forEach((user) => {
      let res
      if (user.isAdmin) res = 'admin'
      else if (user.isService) res = 'service'
      else if (user.isManager) res = 'manager'
      else res = 'user'

      if (!levels.includes(res)) levels.push(res)
    })

    return levels
  }, [selectedUserList])

  // managers can't update admin users
  const managerDisabled = levels.some((l) => ['admin'].includes(l)) && !isAdmin && !isSelfSelected

  const shortcuts = useMemo(
    () => [
      {
        key: 'n',
        action: () => setShowNewUser(true),
      },
    ],
    [showNewUser],
  )

  return (
    <>
      <Shortcuts shortcuts={shortcuts} deps={[showNewUser]} />

      <NewUser
        onHide={(newUsers: string[] = []) => {
          setShowNewUser(false)
          if (newUsers.length) setSelectedUsers(newUsers)
        }}
        onSuccess={undefined}
        open={showNewUser}
        accessGroupsData={accessGroupsData}
      />

      <NewServiceUser
        onHide={(newUsers: string[] = []) => {
          setShowNewServiceUser(false)
          if (newUsers.length) setSelectedUsers(newUsers)
        }}
        onSuccess={undefined}
        open={showNewServiceUser}
      />

      <main>
        <Section>
          <Toolbar>
            <Button
              onClick={openNewUser}
              label="Add new user"
              icon="person_add"
              variant="filled"
              data-shortcut="n"
            />
            <Button onClick={openNewServiceUser} label="Add service user" icon="person_add" />
            <form style={{ flex: 1 }} autoComplete="off" onSubmit={(e) => e.preventDefault()}>
              <SearchInput
                style={{ width: '100%', minWidth: 150 }}
                placeholder="Filter users"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoComplete="search-users"
              />
            </form>
            <UsersOverview users={userList} />
            <Button
              onClick={() => setShowInviteUser(true)}
              label="Send invite"
              icon="mail"
              disabled={!selectedUsers.length}
            />
            <TableExportButton onImport={() => openImportDialog('user')} />
            <UsersExportSource
              users={userListWithAccessGroups}
              tableUsers={filteredData}
              selectedUsers={selectedUsers}
            />
            <Button label="Licenses" icon="groups" onClick={() => setShowLicenses('true')} />
          </Toolbar>
          <Splitter
            style={{ width: '100%', height: '100%' }}
            layout="horizontal"
            stateKey="users-panels"
            stateStorage="local"
          >
            <SplitterPanel size={50}>
              <UserList
                userList={userList}
                tableList={filteredData}
                onSelectUsers={setSelectedUsers}
                {...{
                  selectedProjects,
                  selectedUsers,
                  setShowSetPassword,
                  setShowRenameUser,
                  setShowDeleteUser,
                  setShowInviteUser,
                  isLoading,
                  selfName,
                  managerDisabled,
                }}
              />
            </SplitterPanel>
            <SplitterPanel
              size={20}
              style={{ minWidth: 370, display: selectedUsers.length ? 'block' : 'none' }}
            >
              {!!selectedUsers.length && (
                <UserDetail
                  setShowRenameUser={setShowRenameUser}
                  selectedUsers={selectedUsers}
                  setShowSetPassword={setShowSetPassword}
                  setShowDeleteUser={setShowDeleteUser}
                  setShowInviteUser={setShowInviteUser}
                  setSelectedUsers={setSelectedUsers}
                  isSelfSelected={isSelfSelected}
                  selectedUserList={selectedUserList}
                  managerDisabled={managerDisabled}
                  accessGroupsData={accessGroupsData}
                  isFetchingUsers={isFetching}
                />
              )}
            </SplitterPanel>
          </Splitter>
        </Section>

        {showRenameUser && (
          <RenameUserDialog
            selectedUsers={selectedUsers}
            onHide={() => setShowRenameUser(false)}
            onSuccess={(name: string) => setSelectedUsers([name])}
          />
        )}

        {showDeleteUser && (
          <DeleteUserDialog
            selectedUsers={selectedUsers}
            onHide={() => setShowDeleteUser(false)}
            onDelete={() => handleDelete(selectedUsers)}
            onDisable={() => handleDisable(selectedUsers)}
          />
        )}

        {showInviteUser && (
          <InviteUserDialog
            isOpen={showInviteUser}
            selectedUserList={selectedUserList}
            onHide={() => setShowInviteUser(false)}
          />
        )}

        {showSetPassword && (
          <SetPasswordDialog
            selectedUsers={selectedUsers}
            onHide={() => {
              setShowSetPassword(false)
            }}
          />
        )}

        {showLicenses && <LicensesDialog onClose={() => setShowLicenses(undefined)} />}
      </main>
    </>
  )
}

export default UsersSettings
