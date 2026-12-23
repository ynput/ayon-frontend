import { useMemo, useState } from 'react'
import SimpleTable, {
  Container,
  SimpleTableProvider,
  type SimpleTableRow,
  type SimpleTableRowContextMenuBuilder,
} from '@shared/containers/SimpleTable'
import { TableListHeader } from '@shared/components/TableListHeader'
import type { AnatomyPresetListItem } from '@shared/api'

interface PresetListProps {
  selectedPreset: string
  setSelectedPreset: (name: string) => void
  onSetPrimary: (name: string) => void
  onDelete: (name: string, isPrimary: boolean) => void
  onRename: (name: string) => void
  presetList: AnatomyPresetListItem[]
  isLoading?: boolean
}

const getRow = (name: string, label: string, primary: boolean): SimpleTableRow => ({
  id: name,
  name,
  label,
  badge: primary ? 'Primary' : undefined,
  subRows: [],
  data: { id: name, primary },
})

const PresetList = ({
  selectedPreset,
  setSelectedPreset,
  onSetPrimary,
  onDelete,
  onRename,
  presetList,
  isLoading,
}: PresetListProps) => {
  const [search, setSearch] = useState<string>()

  const getMenuItems: SimpleTableRowContextMenuBuilder = (_e, { row }) => {
    const {
      name,
      data: { primary },
    } = row.original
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
  const presetListWithBuiltIn = useMemo(() => {
    const noPrimary = presetList.every((preset) => !preset.primary)
    return [
      getRow('_', 'AYON default (read only)', noPrimary),
      ...presetList.map(({ name, primary }) => getRow(name, name, primary)),
    ]
  }, [presetList])

  return (
    <SimpleTableProvider
      rowSelection={{ [selectedPreset]: true }}
      onRowSelectionChange={(rows) => setSelectedPreset(Object.keys(rows)[0])}
    >
      <Container>
        <TableListHeader
          title="Anatomy presets"
          searchLabel="Search presets"
          search={search}
          onSearch={setSearch}
        />
        <SimpleTable
          ariaLabel="Anatomy presets"
          data={presetListWithBuiltIn}
          isLoading={!!isLoading}
          globalFilter={search}
          isMultiSelect={false}
          enableClickToDeselect={false}
          emptyMessage="No presets found"
          rowContextMenuBuilders={[getMenuItems]}
        />
      </Container>
    </SimpleTableProvider>
  )
}

export default PresetList
