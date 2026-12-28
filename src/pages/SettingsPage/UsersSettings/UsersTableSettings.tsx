import { SettingsPanel } from '@shared/components/SettingsPanel'
import type { SettingConfig } from '@shared/components/SettingsPanel'
import { SortSettings } from '@shared/components/SettingsPanel/SortSettings'
import { ColumnsSettings } from '@shared/components/ProjectTableSettings/ColumnsSettings'
import { useGetUserPoolsQuery } from '@shared/api'
import type { AttributeModel } from '@shared/api'
import type { RecordsTableState } from '@shared/containers'
import { getAttributeColumns, USER_COLUMNS } from './usersColumns'

interface UsersTableSettingsProps {
  tableState: RecordsTableState
  onTableStateChange: (change: RecordsTableState) => void
  attributes: AttributeModel[]
}

/** What the Customize button opens: the columns and the sort of the users table */
const UsersTableSettings = ({
  tableState,
  onTableStateChange,
  attributes,
}: UsersTableSettingsProps) => {
  const { order = [], sizing = {}, visibility = {}, sorting = [] } = tableState
  const { data: userPools } = useGetUserPoolsQuery()
  const attributeColumns = getAttributeColumns(attributes)
  const columns = [
    ...USER_COLUMNS.filter(({ value }) => value !== 'userPool' || userPools?.length),
    ...attributeColumns,
  ]
  const visibleCount = columns.filter(({ value }) => visibility[value] !== false).length
  const [firstSort, ...otherSorts] = sorting
  const firstSortLabel = columns.find(({ value }) => value === firstSort?.id)?.label

  const settings: SettingConfig[] = [
    {
      id: 'columns',
      title: 'Columns',
      icon: 'view_column',
      preview: `${visibleCount}/${columns.length}`,
      component: (
        <ColumnsSettings
          columns={columns}
          columnVisibility={visibility}
          defaultColumnVisibility={Object.fromEntries(
            columns.map((column) => [column.value, !attributeColumns.includes(column)]),
          )}
          updateColumnVisibility={(visibility) => onTableStateChange({ visibility })}
          columnPinning={{}}
          columnOrder={order}
          setColumnsConfig={({ columnOrder, columnVisibility }) =>
            onTableStateChange({ order: columnOrder, visibility: columnVisibility })
          }
          columnSizing={sizing}
          sorting={sorting}
          rowHeight={34}
        />
      ),
    },
    {
      id: 'sort-by',
      title: 'Sort',
      icon: 'sort',
      preview: firstSortLabel
        ? `${firstSortLabel}${otherSorts.length ? ` +${otherSorts.length}` : ''}`
        : 'None',
      component: (
        <SortSettings
          sorting={sorting}
          options={columns}
          onChange={(sorting) => onTableStateChange({ sorting })}
        />
      ),
    },
  ]

  return <SettingsPanel settings={settings} />
}

export default UsersTableSettings
