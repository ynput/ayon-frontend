import { useMemo } from 'react'
import type { TableListHeaderItem } from '@shared/components/TableListHeader'
import { useCreateContextMenu } from '@shared/containers/ContextMenu'
import type { SimpleTableRowContextMenuBuilder } from '@shared/containers/SimpleTable'
import SearchableList from './SearchableList'

interface TeamListProps {
  teams: { name: string }[]
  isLoading?: boolean
  // can only view the teams: no create, duplicate and delete
  readOnly?: boolean
  selection: string[]
  onSelect: (teams: string[]) => void
  onDelete: (teams: string[]) => void
  onNewTeam: () => void
  onDuplicate: () => void
}

const TeamList = ({
  teams,
  isLoading,
  readOnly,
  selection,
  onSelect,
  onDelete,
  onNewTeam,
  onDuplicate,
}: TeamListProps) => {
  const rows = useMemo(
    () =>
      teams.map(({ name }) => ({ id: name, label: name })).sort((a, b) => a.id.localeCompare(b.id)),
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
    <SearchableList
      title="Teams"
      searchLabel="Search teams"
      menuItems={headerItems}
      rows={rows}
      isLoading={isLoading}
      selection={selection}
      onSelectionChange={onSelect}
      emptyMessage="No teams found"
      emptyIcon="groups"
      rowIdPrefix="team"
      rowContextMenuBuilders={[getRowMenu]}
      onContextMenu={readOnly ? undefined : showContextMenu}
    />
  )
}

export default TeamList
