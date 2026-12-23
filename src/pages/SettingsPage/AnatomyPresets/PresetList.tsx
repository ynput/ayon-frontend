import { useMemo } from 'react'
import { Icon, TablePanel } from '@ynput/ayon-react-components'
import { RecordsTable, type ListTableRowContextMenuBuilder } from '@shared/containers'
import type { AnatomyPresetListItem } from '@shared/api'
import type { ColumnDef } from '@tanstack/react-table'

type PresetRow = Pick<AnatomyPresetListItem, 'name' | 'primary'> & { label: string }

interface PresetListProps {
  selectedPreset: string
  setSelectedPreset: (name: string) => void
  onSetPrimary: (name: string) => void
  onDelete: (name: string, isPrimary: boolean) => void
  onRename: (name: string) => void
  presetList: AnatomyPresetListItem[]
  isLoading?: boolean
}

const COLUMNS: ColumnDef<PresetRow, any>[] = [
  { id: 'name', header: 'Name', accessorKey: 'label', size: 160, meta: { listTableGrow: true } },
  {
    id: 'primary',
    header: 'Primary',
    accessorKey: 'primary',
    size: 80,
    cell: ({ getValue }) => (getValue() ? <Icon icon="check" /> : null),
  },
]

const PresetList = ({
  selectedPreset,
  setSelectedPreset,
  onSetPrimary,
  onDelete,
  onRename,
  presetList,
  isLoading,
}: PresetListProps) => {
  const getMenuItems: ListTableRowContextMenuBuilder<PresetRow> = (_e, { row }) => {
    const { name, primary } = row.original
    const isBuiltIn = name === '_'

    return [
      {
        label: 'Set as primary',
        icon: 'flag',
        command: () => onSetPrimary(name),
        disabled: primary || isBuiltIn,
      },
      {
        label: 'Rename',
        icon: 'edit',
        disabled: isBuiltIn,
        command: () => onRename(name),
      },
      {
        label: 'Delete',
        icon: 'delete',
        disabled: isBuiltIn,
        command: () => onDelete(name, primary),
        danger: true,
      },
    ]
  }

  // add built-in presets to the start of the list
  const presetListWithBuiltIn = useMemo<PresetRow[]>(() => {
    const noPrimary = presetList.every((preset) => !preset.primary)
    return [
      {
        name: '_',
        label: 'AYON default (read only)',
        primary: noPrimary,
      },
      ...presetList.map((preset) => ({
        ...preset,
        label: preset.name,
      })),
    ]
  }, [presetList])

  return (
    <TablePanel style={{ height: '100%' }}>
      <RecordsTable
        ariaLabel="Anatomy presets"
        data={presetListWithBuiltIn}
        columns={COLUMNS}
        getRowId={(preset) => preset.name}
        isLoading={isLoading}
        loadingRows={6}
        selectedRows={[selectedPreset]}
        onSelectedRowsChange={([name]) => setSelectedPreset(name)}
        rowContextMenuBuilders={[getMenuItems]}
      />
    </TablePanel>
  )
}

export default PresetList
