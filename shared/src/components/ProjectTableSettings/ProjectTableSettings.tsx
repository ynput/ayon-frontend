import { checkColumnVisibility } from '@shared/containers/ProjectTreeTable/utils/checkColumnVisibility'
import { useColumnSettingsContext } from '@shared/containers/ProjectTreeTable/context/column-settings'
import { useProjectTableContext } from '@shared/containers/ProjectTreeTable/context/project-table'
import { Button, ButtonProps } from '@ynput/ayon-react-components'
import { FC, useEffect, useState } from 'react'
import styled from 'styled-components'
import { useSettingsPanel, type SettingHighlightedId } from '@shared/context'
import { SettingsPanel } from '@shared/components/SettingsPanel/SettingsPanel'
import type { SettingConfig } from '@shared/components/SettingsPanel/SettingsPanel'
import { ColumnsSettingsWithContext } from './ColumnsSettings'
import { SizeSlider } from '../SizeSlider'
import { useGroupBySettings } from '@shared/containers/ProjectTreeTable/hooks/useGroupBySettings'
import { useSortBySettings } from '@shared/containers/ProjectTreeTable/hooks/useSortBySettings'
import { useAddColumnsMenu } from './useAddColumnsMenu'
import { useProjectTableColumnItems } from './useProjectTableColumnItems'
import { normalizeColumnId } from '@shared/containers/ProjectTreeTable/utils/columnIds'
import type { MenuItemType } from '../Menu'
import type { AddColumnItem } from './addColumnsMenu'
import type { EntityType, ParentColumnDefinition } from '@shared/containers'
import type { ColumnIdAliases } from '@shared/containers/ProjectTreeTable/utils/columnIds'

const StyledCustomizeButton = styled(Button)`
  min-width: 120px;
`

const HeaderActionButton = styled(Button)`
  padding: 4px !important;
`

interface Props extends ButtonProps {
  defaultSelected?: string | null
}

export const CustomizeButton = ({ defaultSelected, className, ...props }: Props) => {
  const { togglePanel, isPanelOpen } = useSettingsPanel()

  return (
    <StyledCustomizeButton
      onClick={() => togglePanel(defaultSelected)}
      icon="settings"
      selected={isPanelOpen}
      {...props}
    >
      Customize
    </StyledCustomizeButton>
  )
}

export type OverviewSettingsChange = (setting: 'columns' | 'group-by', value: any) => void

export type ProjectTableSettingsProps = {
  settings?: SettingConfig[]
  extraColumns?: Pick<AddColumnItem, 'value' | 'label' | 'icon' | 'menu'>[]
  hiddenColumns?: string[]
  hiddenSettings?: ('columns' | 'row-height' | 'group-by' | 'sort-by')[]
  highlighted?: SettingHighlightedId
  includeLinks?: boolean
  hideSortBy?: boolean
  order?: string[]
  scope?: string
  // page actions appended to the end of the add-column menu
  extraMenuItems?: MenuItemType[]
  parentColumns?: ParentColumnDefinition[]
  parentLinkScopes?: EntityType[]
  // attributes in the add-column menu itself instead of in a submenu
  flatAttributes?: boolean
  columnIdAliases?: ColumnIdAliases
}

export const ProjectTableSettings: FC<ProjectTableSettingsProps> = ({
  settings = [],
  extraColumns,
  hiddenColumns,
  hiddenSettings = [],
  highlighted,
  includeLinks = true,
  hideSortBy = false,
  order,
  scope,
  extraMenuItems,
  parentColumns,
  parentLinkScopes,
  columnIdAliases,
  flatAttributes,
}) => {
  const { scopes } = useProjectTableContext()
  const {
    columnVisibility,
    defaultColumnVisibility,
    rowHeight = 34,
    updateRowHeight,
    updateRowHeightWithPersistence,
  } = useColumnSettingsContext()

  const { isPanelOpen, selectedSetting } = useSettingsPanel()

  const [search, setSearch] = useState<string | null>(null)

  useEffect(() => {
    if (search === null) return
    if (!isPanelOpen || selectedSetting !== 'columns') setSearch(null)
  }, [isPanelOpen, selectedSetting, search])

  // a different entity scope (switching lists) means a different column set
  const scopeKey = `${scope ?? ''}:${scopes.join()}`
  useEffect(() => {
    setSearch(null)
  }, [scopeKey])

  const { columns, visibleColumns } = useProjectTableColumnItems({
    extraColumns,
    hiddenColumns,
    includeLinks,
    parentColumns,
    parentLinkScopes,
  })
  const normalizedHighlighted = highlighted
    ? normalizeColumnId(highlighted, columnIdAliases)
    : highlighted

  const visibleCount = visibleColumns.filter((column) =>
    checkColumnVisibility(columnVisibility, column.value, defaultColumnVisibility),
  ).length

  const {
    menuItems: addColumnMenuItems,
    dragOverlay,
    onColumnDragStart,
    isColumnDragging,
  } = useAddColumnsMenu({
    columns: visibleColumns,
    scopes,
    extraItems: extraMenuItems,
    flatAttributes,
  })

  const groupBySettings = useGroupBySettings({ scope })
  const sortBySettings = useSortBySettings(columns)

  const defaultSettings: (SettingConfig | undefined | null)[] = [
    {
      id: 'columns',
      title: 'Columns',
      icon: 'view_column',
      preview: `${visibleCount}/${visibleColumns.length}`,
      headerActions: (
        <HeaderActionButton
          variant="text"
          icon="search"
          data-tooltip="Search columns"
          selected={typeof search === 'string'}
          onClick={() => setSearch(typeof search === 'string' ? null : '')}
        />
      ),
      component: (
        <>
          <ColumnsSettingsWithContext
            columns={visibleColumns}
            highlighted={normalizedHighlighted}
            scopes={scopes}
            search={search}
            onSearchChange={setSearch}
            addColumnMenuItems={addColumnMenuItems}
            onColumnDragStart={onColumnDragStart}
            isColumnDragging={isColumnDragging}
          />
          {dragOverlay}
        </>
      ),
    },
    hideSortBy ? null : sortBySettings,
    groupBySettings,
    {
      id: 'row-height',
      component: (
        <SizeSlider
          value={rowHeight}
          onChange={updateRowHeight}
          onChangeComplete={updateRowHeightWithPersistence}
          title="Row height"
          id="row-height-slider"
        />
      ),
    },
  ].filter(Boolean)

  // Merge extra settings: replace defaults with matching ids, append the rest
  settings.forEach((setting) => {
    if (hiddenSettings.includes(setting.id as any)) return
    const existingIndex = defaultSettings.findIndex((s) => s && 'id' in s && s.id === setting.id)
    if (existingIndex !== -1) {
      defaultSettings[existingIndex] = setting
    } else {
      defaultSettings.push(setting)
    }
  })
  return <SettingsPanel settings={defaultSettings as SettingConfig[]} order={order} />
}
