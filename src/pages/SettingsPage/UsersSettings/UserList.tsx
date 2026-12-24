import { TablePanel, Section } from '@ynput/ayon-react-components'
import UserImage from '@shared/components/UserImage'
import { BooleanValue } from '@shared/components'

import './users.scss'

import { memo, useMemo } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import styled from 'styled-components'
import { RecordsTable } from '@shared/containers'
import type { RecordsTableProps, RecordsTableState } from '@shared/containers'
import { useTableExportContext } from '@shared/context'
import clsx from 'clsx'
import { useGetUserPoolsQuery } from '@shared/api'
import InvitationStatus from './InvitationStatus'
import { getInvitationState } from './InvitationStatusHelpers'
import { useAddonUserMenuItemsFor } from '@shared/components/AddonLayout/addonUserDetailsHelpers'
import type { MenuItemType } from '@shared/components/Menu/Menu'
import type { SettingsUser } from './UsersSettings.types'
import { getUserColumnLabel, type UserColumnId } from './usersColumns'

const StyledTable = styled(RecordsTable<SettingsUser>)`
  .inactive .user-image {
    opacity: 0.7;
  }
` as typeof RecordsTable<SettingsUser>

const StyledProfileRow = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-large);
  min-width: 0;

  span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
`

const StyledLicense = styled.span`
  &.invalid {
    color: var(--md-sys-color-error);
  }
`

interface ProfileRowProps {
  rowData: { name: string; self?: boolean; isMissing?: boolean; missingReason?: string }
}

export const ProfileRow = ({ rowData }: ProfileRowProps) => {
  const { name, self, isMissing, missingReason } = rowData
  return (
    <StyledProfileRow data-tooltip={missingReason}>
      <UserImage
        name={name}
        size={25}
        style={{
          transform: 'scale(0.8)',
          minHeight: 25,
          minWidth: 25,
          maxHeight: 25,
          maxWidth: 25,
        }}
        highlight={self}
      />
      <span
        style={{
          color: isMissing ? 'var(--color-hl-error)' : 'inherit',
        }}
      >
        {name}
      </span>
    </StyledProfileRow>
  )
}

const getUserRole = (user: SettingsUser) => {
  if (user.isAdmin) return 'Admin'
  if (user.isService) return 'Service'
  if (user.isManager) return 'Manager'
  return 'User'
}

const getUserId = (user: SettingsUser) => user.name

const isInactive = (user: SettingsUser) => !user.active

type PagingProps = Pick<
  RecordsTableProps<SettingsUser>,
  'fetchNextPage' | 'hasNextPage' | 'isFetchingNextPage' | 'scrollResetKey'
>

interface UserListProps extends PagingProps {
  selectedUsers: string[]
  // the selected users, also the ones the table has not loaded
  selectedUserList: SettingsUser[]
  // the loaded users, filtered and sorted by the server
  userList: SettingsUser[]
  tableState: RecordsTableState
  onTableStateChange: (change: RecordsTableState) => void
  isStale?: boolean
  hasError?: boolean
  setShowRenameUser: (show: boolean) => void
  setShowDeleteUser: (show: boolean) => void
  setShowSetPassword: (show: boolean) => void
  setShowInviteUser: (show: boolean) => void
  isLoading: boolean
  onSelectUsers: (userNames: string[]) => void
  selfName: string
  managerDisabled?: boolean
}

const UserList = ({
  selectedUsers,
  selectedUserList,
  userList,
  tableState,
  onTableStateChange,
  isStale,
  hasError,
  setShowRenameUser,
  setShowDeleteUser,
  setShowSetPassword,
  setShowInviteUser,
  isLoading,
  onSelectUsers,
  selfName,
  managerDisabled,
  ...pagingProps
}: UserListProps) => {
  // GET LICENSE USER POOLS
  const { data: userPools } = useGetUserPoolsQuery()
  const tableExport = useTableExportContext()

  // IDEA: Can these go into the details panel as well?
  // built from the right-clicked selection; the dialogs act on the selected users, so an action
  // selects a right-clicked user that is not selected yet
  const ctxMenuItems = (newSelectedUsers: string[]) => {
    const withSelection = (open?: () => void) => () => {
      if (newSelectedUsers !== selectedUsers) onSelectUsers(newSelectedUsers)
      open?.()
    }
    // the selection, or the right-clicked user alone
    const ctxSelection =
      newSelectedUsers === selectedUsers
        ? selectedUserList
        : userList.filter((u) => newSelectedUsers.includes(u.name))
    const ctxSelfSelected = newSelectedUsers.includes(selfName)
    const ctxHasInvitable = ctxSelection.some((u) => !!u.attrib?.email)
    // the addons' items of the details panel's "more" menu (userDetails.menuItem)
    const addonMenu = addonMenuItemsFor(ctxSelection)
    addonMenu.prefetch()
    // as the panel's items (id and slot inspector tags), with the context menu's `command`
    const toCtxItem = ({ onClick, ...item }: MenuItemType) => ({
      ...item,
      command: withSelection(onClick as (() => void) | undefined),
    })
    const inviteLabel =
      ctxSelection.length === 1 && getInvitationState(ctxSelection[0]) === 'pending'
        ? 'Resend'
        : 'Invite'

    return [
      ...addonMenu.topItems.map(toCtxItem),
      {
        label: 'Set username',
        disabled: ctxSelection.length !== 1,
        command: withSelection(() => setShowRenameUser(true)),
        icon: 'edit',
      },
      {
        label: 'Set password',
        disabled: ctxSelection.length !== 1,
        command: withSelection(() => setShowSetPassword(true)),
        icon: 'key',
      },
      {
        label: inviteLabel,
        disabled: !ctxHasInvitable || managerDisabled,
        command: withSelection(() => setShowInviteUser(true)),
        icon: 'mail',
      },
      {
        label: 'Export',
        icon: 'download',
        powerFeature: 'tableExport',
        disabled: !ctxSelection.length,
        command: withSelection(() => tableExport?.openExport('selection')),
      },
      ...addonMenu.items.map(toCtxItem),
      {
        label: 'Delete selected',
        disabled: !ctxSelection.length || ctxSelfSelected,
        command: withSelection(() => setShowDeleteUser(true)),
        icon: 'delete',
        danger: true,
      },
    ]
  }

  const addonMenuItemsFor = useAddonUserMenuItemsFor(!!managerDisabled)

  const columns = useMemo(() => {
    const columns: (ColumnDef<SettingsUser, any> | false)[] = [
      {
        id: 'name',
        size: 200,
        cell: ({ row }) => <ProfileRow rowData={row.original} />,
      },
      { id: 'fullName', size: 180, accessorFn: (u) => u.attrib?.fullName },
      { id: 'email', size: 240, accessorFn: (u) => u.attrib?.email },
      !!userPools?.length && {
        id: 'userPool',
        size: 150,
        cell: ({ row }) => {
          const { userPool } = row.original
          if (!userPool) return null
          const pool = userPools.find((p) => p.id === userPool)
          return (
            <StyledLicense className={clsx('ellipsis', { invalid: !pool })}>
              {pool?.label || 'Invalid'}
            </StyledLicense>
          )
        },
      },
      { id: 'accessLevel', size: 120, accessorFn: getUserRole },
      {
        id: 'defaultAccessGroups',
        size: 190,
        accessorFn: (u) => u.defaultAccessGroups?.join(', '),
      },
      {
        id: 'hasPassword',
        size: 120,
        cell: ({ row }) => <BooleanValue value={!!row.original.hasPassword} />,
      },
      {
        id: 'active',
        size: 80,
        cell: ({ row }) => <BooleanValue value={!!row.original.active} />,
      },
      {
        id: 'invitation',
        size: 210,
        cell: ({ row }) => <InvitationStatus user={row.original} plain />,
      },
    ]
    return columns
      .filter((column) => column !== false)
      .map(
        (column): ColumnDef<SettingsUser, any> => ({
          header: getUserColumnLabel(column.id as UserColumnId),
          // only columns with a value can sort, by the server
          accessorFn: getUserId,
          ...column,
        }),
      )
  }, [userPools])

  // Render
  return (
    <Section wrap>
      <TablePanel>
        <StyledTable
          ariaLabel="Users"
          tableState={tableState}
          onTableStateChange={onTableStateChange}
          data={userList}
          columns={columns}
          getRowId={getUserId}
          getIsRowInactive={isInactive}
          isLoading={isLoading}
          isStale={isStale}
          loadingRows={40}
          emptyMessage={hasError ? 'Unable to load users' : 'No users found'}
          enableSorting
          manualSorting
          enableColumnReordering
          enableColumnVisibility
          multiSelection
          selectedRows={selectedUsers}
          onSelectedRowsChange={onSelectUsers}
          selectOnContextMenu={false}
          {...pagingProps}
          rowContextMenuBuilders={[(_e, { selectedRows }) => ctxMenuItems(selectedRows)]}
        />
      </TablePanel>
    </Section>
  )
}

export default memo(UserList)
