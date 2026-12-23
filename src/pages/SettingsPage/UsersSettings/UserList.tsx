import { TablePanel, Section } from '@ynput/ayon-react-components'
import UserImage from '@shared/components/UserImage'
import { BooleanValue } from '@shared/components'

import './users.scss'

import { memo, useMemo } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import styled from 'styled-components'
import { RecordsTable } from '@shared/containers'
import { useTableExportContext } from '@shared/context'
import clsx from 'clsx'
import { useGetUserPoolsQuery } from '@shared/api'
import { getUserComparators, USERS_TABLE_STATE_KEY } from './tableSorting'
import InvitationStatus from './InvitationStatus'
import { getInvitationState } from './InvitationStatusHelpers'
import { useAddonUserMenuItemsFor } from '@shared/components/AddonLayout/addonUserDetailsHelpers'
import type { MenuItemType } from '@shared/components/Menu/Menu'
import type { SettingsUser } from './UsersSettings.types'

// a row of the table: UsersSettings turns the access groups into what the search reads
type TableUser = Omit<SettingsUser, 'accessGroups'> & { accessGroupList?: string[] }

const StyledTable = styled(RecordsTable<TableUser>)`
  .inactive .user-image {
    opacity: 0.7;
  }
` as typeof RecordsTable<TableUser>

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

const getUserRole = (user: TableUser) => {
  if (user.isAdmin) return 'Admin'
  if (user.isService) return 'Service'
  if (user.isManager) return 'Manager'
  return 'User'
}

const getUserId = (user: TableUser) => user.name

const isInactive = (user: TableUser) => !user.active

interface UserListProps {
  selectedUsers: string[]
  userList: SettingsUser[]
  tableList: TableUser[]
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
  userList,
  tableList,
  setShowRenameUser,
  setShowDeleteUser,
  setShowSetPassword,
  setShowInviteUser,
  isLoading,
  onSelectUsers,
  selfName,
  managerDisabled,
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
    const ctxSelection = userList.filter((u) => newSelectedUsers.includes(u.name))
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
    const comparators = getUserComparators(userPools || [])
    const columns: (ColumnDef<TableUser, any> | false)[] = [
      {
        id: 'name',
        header: 'Username',
        size: 200,
        cell: ({ row }) => <ProfileRow rowData={row.original} />,
      },
      { id: 'fullName', header: 'Full name', size: 180, accessorFn: (u) => u.attrib?.fullName },
      { id: 'email', header: 'Email', size: 240, accessorFn: (u) => u.attrib?.email },
      !!userPools?.length && {
        id: 'userPool',
        header: 'License',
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
      { id: 'accessLevel', header: 'Access level', size: 120, accessorFn: getUserRole },
      {
        id: 'defaultAccessGroups',
        header: 'Default projects access',
        size: 190,
        accessorFn: (u) => u.defaultAccessGroups?.join(', '),
      },
      {
        id: 'hasPassword',
        header: 'Has password',
        size: 120,
        cell: ({ row }) => <BooleanValue value={!!row.original.hasPassword} />,
      },
      {
        id: 'active',
        header: 'Active',
        size: 80,
        cell: ({ row }) => <BooleanValue value={!!row.original.active} />,
      },
      {
        id: 'invitation',
        header: 'Invitation',
        size: 210,
        cell: ({ row }) => <InvitationStatus user={row.original} plain />,
      },
    ]
    return columns
      .filter((column) => column !== false)
      .map(
        (column): ColumnDef<TableUser, any> => ({
          // only columns with a value can sort; the comparators read the user
          accessorFn: getUserId,
          sortingFn: (a, b) => comparators[column.id as string](a.original, b.original),
          // the comparators place the users without a value, the same way in the export
          sortUndefined: false,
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
          stateKey={USERS_TABLE_STATE_KEY}
          // A to Z already (UsersSettings), as the export reads it
          data={tableList}
          columns={columns}
          getRowId={getUserId}
          getIsRowInactive={isInactive}
          isLoading={isLoading}
          loadingRows={40}
          emptyMessage="No users found"
          enableSorting
          enableColumnReordering
          multiSelection
          selectedRows={selectedUsers}
          onSelectedRowsChange={onSelectUsers}
          selectOnContextMenu={false}
          rowContextMenuBuilders={[(_e, { selectedRows }) => ctxMenuItems(selectedRows)]}
        />
      </TablePanel>
    </Section>
  )
}

// memo: typing in the search box re-renders the page, the table only changes with the results
export default memo(UserList)
