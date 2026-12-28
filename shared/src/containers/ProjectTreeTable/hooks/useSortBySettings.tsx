import { useColumnSettingsContext, useProjectTableContext } from '../context'
import {
  getColumnIcon,
  getFolderAttribSortKey,
  getScopedHeader,
  getSortableColumnOptions,
  isMultiSelectAttribute,
} from '../buildTreeTableColumns'
import { parseScopedColumnId } from '../utils/cellUtils'
import { SortSettings } from '@shared/components/SettingsPanel/SortSettings'
import type { SettingsPanelItem } from '@shared/components/SettingsPanel/SettingsPanelItemTemplate'

type SortColumn = { value: string; label: string; icon?: string }

export const useSortBySettings = (columns: SortColumn[] = []) => {
  const { sorting, updateSorting } = useColumnSettingsContext()
  const { attribFields, scopes } = useProjectTableContext()

  const options: SettingsPanelItem[] = [
    ...getSortableColumnOptions(scopes, columns).map(
      (option): SettingsPanelItem => ({
        value: option.id,
        label: option.label,
      }),
    ),
    ...attribFields
      .filter(
        (field) => field.scope?.some((s) => scopes.includes(s)) && !isMultiSelectAttribute(field),
      )
      .map(
        (field): SettingsPanelItem => ({
          value: `attrib_${field.name}`,
          label: field.data.title || field.name,
        }),
      ),
    // the folder attribute columns of pages that have them (folder_attrib_<name>)
    ...columns
      .filter((column) => {
        if (!getFolderAttribSortKey(column.value)) return false
        const name = parseScopedColumnId(column.value).field
        const field = attribFields.find((f) => f.name === name && f.scope?.includes('folder'))
        return !!field && !isMultiSelectAttribute(field)
      })
      .map((column) => ({
        value: column.value,
        label: getScopedHeader('folder', column.label),
        icon: column.icon,
      })),
  ].map((option) => ({ ...option, icon: option.icon || getColumnIcon(option.value) }))

  // Mirror the live sorting state so the panel stays in sync with the header
  // sort icons, even for columns that aren't predefined sort options.
  const optionIds = new Set(options.map((option) => option.value))
  const allOptions = [
    ...options,
    ...sorting
      .filter((s) => !optionIds.has(s.id))
      .map((s) => ({
        value: s.id,
        label: columns.find((c) => c.value === s.id)?.label ?? s.id,
        icon: getColumnIcon(s.id),
      })),
  ]

  const labelFor = (id: string) => allOptions.find((o) => o.value === id)?.label ?? id

  const preview = sorting.length
    ? labelFor(sorting[0].id) + (sorting.length > 1 ? ` +${sorting.length - 1}` : '')
    : 'None'

  return {
    id: 'sort-by',
    title: 'Sort',
    icon: 'sort',
    preview,
    component: <SortSettings sorting={sorting} options={allOptions} onChange={updateSorting} />,
  }
}
