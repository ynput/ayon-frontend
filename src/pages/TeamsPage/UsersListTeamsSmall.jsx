import { TablePanel, Section } from '@ynput/ayon-react-components'
import { RecordsTable } from '@shared/containers'
import TeamMemberRow from './TeamMemberRow'

const COLUMNS = [
  {
    id: 'name',
    header: 'User',
    accessorKey: 'name',
    cell: ({ row }) => <TeamMemberRow rowData={row.original} />,
  },
]

const UsersListTeamsSmall = ({ onContextMenu, ...tableProps }) => (
  <Section>
    <TablePanel onContextMenu={onContextMenu}>
      <RecordsTable {...tableProps} columns={COLUMNS} />
    </TablePanel>
  </Section>
)

export default UsersListTeamsSmall
