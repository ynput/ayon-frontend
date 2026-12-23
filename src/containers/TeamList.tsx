import { useMemo, useState, type CSSProperties } from 'react'
import { TableListHeader, type TableListHeaderItem } from '@shared/components/TableListHeader'
import { useCreateContextMenu } from '@shared/containers/ContextMenu'
import SimpleTable, {
  Container,
  SimpleTableProvider,
  type SimpleTableRow,
  type SimpleTableRowContextMenuBuilder,
} from '@shared/containers/SimpleTable'

interface TeamListProps {
  teams: { name: string }[]
  isLoading?: boolean
  // can only view the teams: no create, duplicate and delete
  readOnly?: boolean
  selection: string[]
  onSelect: (teams: string[]) => void
  style?: CSSProperties
  onDelete: (teams: string[]) => void
  onNewTeam: () => void
  onDuplicate: () => void
}

const TeamList = ({
  teams,
  isLoading = false,
  readOnly,
  selection,
  onSelect,
  style,
  onDelete,
  onNewTeam,
  onDuplicate,
}: TeamListProps) => {
  const [search, setSearch] = useState<string>()

  const tableData = useMemo(
    () =>
      teams
        .map(
          ({ name }): SimpleTableRow => ({
            id: name,
            name,
            label: name,
            subRows: [],
            data: { id: name },
          }),
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [teams],
  )

  // the actions on some teams, in the header (the selected ones) and the menu of a row
  const getActions = (names: string[]) =>
    [
      {
        id: 'create',
        label: 'Create team',
        icon: 'add',
        command: onNewTeam,
      },
      {
        id: 'duplicate',
        label: 'Duplicate team',
        icon: 'content_copy',
        // duplicating copies the selected team
        command: () => {
          if (!selection.includes(names[0])) onSelect(names)
          onDuplicate()
        },
        disabled: names.length !== 1,
      },
      {
        id: 'delete',
        label: `Delete team${names.length > 1 ? 's' : ''}`,
        icon: 'delete',
        command: () => onDelete(names),
        disabled: !names.length,
        danger: true,
      },
    ].filter(() => !readOnly)

  const headerItems = getActions(selection).map(
    ({ command, ...item }): TableListHeaderItem => ({
      ...item,
      onClick: command,
      isPinned: item.id === 'create',
    }),
  )

  // a right-clicked team that is not selected is acted on alone
  const getRowMenu: SimpleTableRowContextMenuBuilder = (_e, { selectedRows }) =>
    getActions(selectedRows)

  // a right-click on the empty space around the rows
  const [showContextMenu] = useCreateContextMenu(getActions([]).filter(({ id }) => id === 'create'))

  return (
    <SimpleTableProvider
      rowSelection={Object.fromEntries(selection.map((name) => [name, true]))}
      onRowSelectionChange={(rows) => onSelect(Object.keys(rows))}
    >
      <Container style={style}>
        <TableListHeader
          title="Teams"
          menuItems={headerItems}
          searchLabel="Search teams"
          search={search}
          onSearch={setSearch}
        />
        <SimpleTable
          ariaLabel="Teams"
          data={tableData}
          isLoading={isLoading}
          globalFilter={search}
          emptyMessage="No teams found"
          emptyIcon="groups"
          rowIdPrefix="team"
          rowContextMenuBuilders={[getRowMenu]}
          onContextMenu={readOnly ? undefined : showContextMenu}
        />
      </Container>
    </SimpleTableProvider>
  )
}

export default TeamList
