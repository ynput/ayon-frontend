import { useMemo } from 'react'
import { TablePanel, Section } from '@ynput/ayon-react-components'
import { RecordsTable } from '@shared/containers'
import { useCreateContextMenu } from '@shared/containers/ContextMenu'

const COLUMNS = [{ id: 'name', header: 'Team', accessorKey: 'name' }]

const TeamList = ({
  teams,
  isLoading,
  selection,
  onSelect,
  styleSection,
  onDelete,
  onNewTeam,
  onDuplicate,
}) => {
  const teamList = useMemo(() => [...teams].sort((a, b) => a.name.localeCompare(b.name)), [teams])

  const createItem = { label: 'Create team', icon: 'group_add', command: onNewTeam }

  // a right-click on the empty space around the rows
  const [globalContextMenuShow] = useCreateContextMenu([createItem])

  // a right-clicked team that is not selected is acted on alone
  const getMenuItems = (_e, { isSelected, selectedRows }) => [
    createItem,
    {
      label: 'Duplicate team',
      icon: 'content_copy',
      // duplicating copies the selected team
      command: () => {
        if (!isSelected) onSelect(selectedRows)
        onDuplicate()
      },
      disabled: selectedRows.length > 1,
    },
    {
      label: `Delete team${selectedRows.length > 1 ? 's' : ''}`,
      icon: 'delete',
      command: () => onDelete(selectedRows),
      danger: true,
    },
  ]

  return (
    <Section style={{ minWidth: 150, maxWidth: 200, ...styleSection }}>
      <TablePanel onContextMenu={globalContextMenuShow}>
        <RecordsTable
          ariaLabel="Teams"
          data={teamList}
          columns={COLUMNS}
          getRowId={(team) => team.name}
          isLoading={isLoading}
          emptyMessage="No teams found"
          multiSelection
          selectedRows={selection}
          onSelectedRowsChange={onSelect}
          selectOnContextMenu={false}
          rowContextMenuBuilders={[getMenuItems]}
        />
      </TablePanel>
    </Section>
  )
}

export default TeamList
