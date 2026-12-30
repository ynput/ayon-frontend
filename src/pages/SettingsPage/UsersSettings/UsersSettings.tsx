import { useEffect, useMemo, useRef, useState } from 'react'
import { type Id, toast } from 'react-toastify'
import { Button, Section, Toolbar } from '@ynput/ayon-react-components'
// Comps
import SetPasswordDialog from './SetPasswordDialog'
import RenameUserDialog from './RenameUserDialog'
// utils
import './users.scss'
import {
  useDeleteUserMutation,
  useUpdateUserMutation,
  useGetStudioAccessGroupsQuery,
} from '@shared/api'
import UserDetail from './userDetail'
import UserList from './UserList'
import { Splitter, SplitterPanel } from '@shared/components/Splitter'
import { getRequestErrorString } from '@shared/util'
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
import UsersSearchFilter from './UsersSearchFilter'
import UsersTableSettings from './UsersTableSettings'
import { Views, ViewsProvider } from '@shared/containers'
import { buildQueryFilters } from '@shared/containers/ProjectTreeTable/hooks/useQueryFilters'
import { serializeViewSorting } from '@shared/util'
import { SettingsPanelProvider, useSettingsPanel } from '@shared/context'
import { CustomizeButton } from '@shared/components'
import { useAppDispatch, useAppSelector } from '@state/store'
import type { UsersPageArgs } from '@shared/api'
import { useUsersViewState } from './hooks/useUsersViewState'
import { useUsersData } from './hooks/useUsersData'
import { useSelectedUsers } from './hooks/useSelectedUsers'
import { useUserAttributes } from './hooks/useUserAttributes'
import { useUsersSummary } from './hooks/useUsersSummary'
import {
  getAttributeColumnId,
  toServerSort,
  USERS_VIEW_TYPE,
  withoutUnknownAttributes,
} from './usersColumns'

const UsersSettingsContent = () => {
  // QUERY PARAMS STATE
  const [searchParams] = useSearchParams()
  const queryNames = searchParams.getAll('name')

  const [selectedUsers, setSelectedUsers] = useState<string[]>([])

  const toastId = useRef<Id | null>(null)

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

  const { attributes, isLoading: isLoadingAttributes } = useUserAttributes()
  const attributeColumnIds = useMemo(
    () => attributes.map(({ name }) => getAttributeColumnId(name)),
    [attributes],
  )

  // the filter, sort and table layout of the selected view
  const { filter, setFilter, tableState, setTableState, summaries, setSummary, isLoadingViews } =
    useUsersViewState(attributeColumnIds)
  const { isPanelOpen: isSettingsOpen } = useSettingsPanel()

  const knownFilter = withoutUnknownAttributes(filter, attributes)
  const filterKey = JSON.stringify(knownFilter)
  const sortKey = JSON.stringify(tableState.sorting)
  const usersArgs = useMemo((): UsersPageArgs => {
    const { combinedFilters, search } = buildQueryFilters({ queryFilters: knownFilter })
    return {
      filter: combinedFilters,
      search: search ?? undefined,
      sortBy: toServerSort(serializeViewSorting(tableState.sorting)),
    }
    // by content: saving a view hands back an equal object
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey, sortKey])

  const {
    users,
    isLoading,
    isStale,
    isRefetching,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    error,
  } = useUsersData(usersArgs, selfName, isLoadingViews || isLoadingAttributes)

  const summaryFooter = useUsersSummary({
    usersArgs,
    attributes,
    tableState,
    summaries,
    setSummary,
    selectedCount: selectedUsers.length,
    skip: isLoadingViews || isLoadingAttributes,
  })

  useEffect(() => {
    if (error) toast.error(`Unable to load users: ${getRequestErrorString(error)}`)
  }, [error])

  // rows of the table, or any other user a dialog or the url picked
  const { selectedUserList, isFetchingSelected } = useSelectedUsers(selectedUsers, users, selfName)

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

        toast.update(toastId.current as Id, {
          render: `Disabled user ${user}`,
          type: toast.TYPE.SUCCESS,
        })
        i += 1
      } catch {
        toast.error(`Unable to disable user: ${user}`)
      }
    }
    setShowDeleteUser(false)
    toast.update(toastId.current as Id, {
      render: `Disabled ${i} user(s)`,
      type: toast.TYPE.SUCCESS,
    })
  }

  const handleDelete = async (users: string[]) => {
    toastId.current = toast.info('Deleting users...')
    let i = 0
    for (const user of users) {
      try {
        await deleteUser({ userName: user }).unwrap()
        toast.update(toastId.current as Id, {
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
    toast.update(toastId.current as Id, {
      render: `Deleted ${i} user(s)`,
      type: toast.TYPE.SUCCESS,
    })
  }

  const openNewUser = () => {
    setShowNewUser(true)
  }
  const openNewServiceUser = () => {
    setShowNewServiceUser(true)
  }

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
      {/* the button goes to the page's tab */}
      <Views />
      <Shortcuts shortcuts={shortcuts} deps={[showNewUser]} />

      <NewUser
        onHide={(newUsers: string[] = []) => {
          setShowNewUser(false)
          if (newUsers.length) setSelectedUsers(newUsers)
        }}
        open={showNewUser}
        accessGroupsData={accessGroupsData}
      />

      <NewServiceUser
        onHide={(newUsers: string[] = []) => {
          setShowNewServiceUser(false)
          if (newUsers.length) setSelectedUsers(newUsers)
        }}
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
            <UsersSearchFilter filter={knownFilter} onChange={setFilter} attributes={attributes} />
            <Button label="Licenses" icon="groups" onClick={() => setShowLicenses('true')} />
            <TableExportButton onImport={() => openImportDialog('user')} />
            <UsersExportSource
              usersArgs={usersArgs}
              selectedUsers={selectedUsers}
              tableState={tableState}
              attributes={attributes}
            />
            <CustomizeButton />
          </Toolbar>
          <Splitter
            style={{ width: '100%', height: '100%' }}
            layout="horizontal"
            stateKey="users-splitter-settings"
            stateStorage="local"
            gutterSize={isSettingsOpen ? 4 : 0}
          >
            <SplitterPanel size={82} style={{ overflow: 'hidden' }}>
              <Splitter
                style={{ width: '100%', height: '100%' }}
                layout="horizontal"
                stateKey="users-panels"
                stateStorage="local"
              >
                <SplitterPanel size={50}>
                  <UserList
                    userList={users}
                    attributes={attributes}
                    selectedUserList={selectedUserList}
                    onSelectUsers={setSelectedUsers}
                    tableState={tableState}
                    onTableStateChange={setTableState}
                    scrollResetKey={JSON.stringify(usersArgs)}
                    footer={users.length ? summaryFooter : undefined}
                    {...{
                      selectedUsers,
                      setShowSetPassword,
                      setShowRenameUser,
                      setShowDeleteUser,
                      setShowInviteUser,
                      isLoading,
                      isStale,
                      hasNextPage,
                      isFetchingNextPage,
                      fetchNextPage,
                      selfName,
                      managerDisabled,
                      hasError: !!error,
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
                      isFetchingUsers={isRefetching || isFetchingSelected}
                    />
                  )}
                </SplitterPanel>
              </Splitter>
            </SplitterPanel>
            {isSettingsOpen ? (
              <SplitterPanel size={18} style={{ minWidth: 260 }}>
                <UsersTableSettings
                  tableState={tableState}
                  onTableStateChange={setTableState}
                  attributes={attributes}
                />
              </SplitterPanel>
            ) : (
              <SplitterPanel style={{ maxWidth: 0 }} />
            )}
          </Splitter>
        </Section>

        {showRenameUser && (
          <RenameUserDialog
            selectedUsers={selectedUsers}
            onHide={() => setShowRenameUser(false)}
            onSuccess={(name) => setSelectedUsers([name])}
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

const UsersSettings = () => {
  const dispatch = useAppDispatch()
  return (
    <ViewsProvider viewType={USERS_VIEW_TYPE} dispatch={dispatch}>
      <SettingsPanelProvider>
        <UsersSettingsContent />
      </SettingsPanelProvider>
    </ViewsProvider>
  )
}

export default UsersSettings
