import { useCallback, useMemo } from 'react'
import { TablePanel, Section, Button } from '@ynput/ayon-react-components'
import type { ColumnDef } from '@tanstack/react-table'
import styled from 'styled-components'

import { TimestampField } from '@containers/fieldFormat'
import { RecordsTable } from '@shared/containers'
import { useGetUserSessionsQuery, type UserSessionModel } from '@shared/api'
import { useInvalidateUserSessionMutation } from '@shared/api'

// its label starts where the column title does, and it fits the standard row height;
// repeated on every row, so it stays quiet until hovered
const InvalidateButton = styled(Button)`
  margin-left: -8px;
  padding: 3px 8px;

  && {
    font-weight: normal;
    color: var(--md-sys-color-on-surface-variant);
  }

  &&:hover {
    color: var(--md-sys-color-error);
  }
`

// older servers list the raw token and no isCurrent
const isCurrentSession = (session: UserSessionModel) =>
  session.isCurrent || session.token === localStorage.getItem('accessToken')

const getSessionId = (session: UserSessionModel) => session.token

const SessionList = ({ userName = '' }: { userName?: string }) => {
  const {
    data: sessionList = [],
    isLoading,
    isUninitialized,
    refetch,
  } = useGetUserSessionsQuery({ userName }, { skip: !userName })

  const [invalidateToken] = useInvalidateUserSessionMutation()

  const invalidate = useCallback(
    (session: UserSessionModel) => {
      invalidateToken({
        name: userName,
        token: session.token,
      })
        .unwrap()
        .then(() => {
          console.log('Session invalidated')
          if (isCurrentSession(session)) {
            localStorage.removeItem('accessToken')
            window.location.reload()
          } else {
            refetch()
          }
        })
        .catch((err) => console.log('Unable to invalidate the session', err))
    },
    [userName, invalidateToken, refetch],
  )

  const columns = useMemo<ColumnDef<UserSessionModel, any>[]>(
    () => [
      { id: 'ip', header: 'IP', size: 200, accessorFn: (s) => s.clientInfo?.ip },
      {
        id: 'platform',
        header: 'Platform',
        size: 160,
        accessorFn: (s) => s.clientInfo?.agent?.platform,
      },
      { id: 'client', header: 'Client', size: 160, accessorFn: (s) => s.clientInfo?.agent?.client },
      { id: 'device', header: 'Device', size: 160, accessorFn: (s) => s.clientInfo?.agent?.device },
      {
        id: 'country',
        header: 'Country',
        size: 160,
        accessorFn: (s) => s.clientInfo?.location?.country,
      },
      { id: 'city', header: 'City', size: 160, accessorFn: (s) => s.clientInfo?.location?.city },
      {
        id: 'lastUsed',
        header: 'Last active',
        size: 180,
        minSize: 170,
        accessorKey: 'lastUsed',
        cell: ({ getValue }) =>
          getValue() ? <TimestampField value={new Date(getValue() * 1000).toISOString()} /> : null,
      },
      {
        id: 'invalidate',
        header: 'Invalidate',
        size: 140,
        enableSorting: false,
        cell: ({ row }) => (
          <InvalidateButton
            variant="text"
            label="Invalidate"
            onClick={() => invalidate(row.original)}
          />
        ),
      },
    ],
    [invalidate],
  )

  // this browser's session
  const currentSession = useMemo(
    () => sessionList.filter(isCurrentSession).map(getSessionId),
    [sessionList],
  )

  return (
    <main>
      <Section style={{ flexGrow: 2 }}>
        <TablePanel>
          <RecordsTable
            ariaLabel="Sessions"
            data={sessionList}
            columns={columns}
            getRowId={getSessionId}
            isLoading={isLoading || isUninitialized}
            emptyMessage="No sessions"
            enableSorting
            selectedRows={currentSession}
          />
        </TablePanel>
      </Section>
    </main>
  )
}

export default SessionList
