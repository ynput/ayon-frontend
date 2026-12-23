import type { MouseEvent } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { TablePanel, Section } from '@ynput/ayon-react-components'
import { RecordsTable, type RecordsTableProps } from '@shared/containers'
import TeamMemberRow from './TeamMemberRow'
import type { TeamUser } from './TeamsPage.types'

interface UsersListTeamsSmallProps extends Omit<RecordsTableProps<TeamUser>, 'columns'> {
  onContextMenu: (e: MouseEvent) => void
}

const COLUMNS: ColumnDef<TeamUser, any>[] = [
  {
    id: 'name',
    header: 'User',
    accessorKey: 'name',
    cell: ({ row }) => <TeamMemberRow rowData={row.original} />,
  },
]

const UsersListTeamsSmall = ({ onContextMenu, ...tableProps }: UsersListTeamsSmallProps) => (
  <Section>
    <TablePanel onContextMenu={onContextMenu}>
      <RecordsTable {...tableProps} columns={COLUMNS} />
    </TablePanel>
  </Section>
)

export default UsersListTeamsSmall
