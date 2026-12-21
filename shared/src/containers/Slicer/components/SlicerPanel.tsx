import { FC, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { menuSection } from '@shared/components/Menu/menuSections'
import { prefetchPiece, useContributions } from '@ynput/ayon-addon'
import type { MenuItemPosition, MenuKind } from '@ynput/ayon-addon'
import { contributionTags, isExample, menuItemsAt } from '@ynput/ayon-addon/host'
import { activateContribution } from '@shared/components/AddonLayout/addonDialogStore'
import type { SimpleTableRowContextMenuBuilder } from '@shared/containers/SimpleTable/SimpleTable.types'
import SimpleTable from '@shared/containers/SimpleTable/SimpleTable'
import { Container, HeaderButton } from '@shared/containers/SimpleTable/SimpleTable.styled'
import { TableListHeader } from '@shared/components/TableListHeader'
import type { TableListHeaderItem } from '@shared/components/TableListHeader'
import { ExpandedState, Row, RowSelectionState } from '@tanstack/react-table'
import type { SimpleTableRow } from '@shared/containers/SimpleTable/SimpleTable.types'

import useTableDataBySlice from '../hooks/useTableDataBySlice'
import {
  useSlicerCounts,
  type GetSlicerCountsSource,
  type SlicerCountsSource,
} from '../hooks/useSlicerCounts'
import clsx from 'clsx'
import { useHierarchyContextMenuItems } from '../hooks/useHierarchyContextMenuItems'
import type { OnAddToList } from '../hooks/useHierarchyContextMenuItems'
import type { SlicePanel as SlicePanelData, SliceType, SliceTypeField } from '../types'
import { SimpleTableProvider } from '@shared/containers/SimpleTable/context/simple-table'
import { OnSliceTypeChange, useSlicerContext } from '../context/slicer'
import styled from 'styled-components'
import { SyncButton } from '@shared/components/SyncButton/SyncButton'
import { useGlobalContext, useProjectFoldersContext, usePowerpack } from '@shared/context'
import { ProjectDataContext } from '@shared/containers/ProjectTreeTable/context/project-data'
import { useSortMenuItem } from '@shared/components/Menu'
import { getSliceSortOptions, getSliceSortSections } from '../util/sliceSort'
import { filterHierarchyRows, hasFolderFilter } from '../util/hierarchyFilter'
import { filterEmptySliceRows } from '../util/filterEmptySliceRows'
import SlicerHierarchyFilter from './SlicerHierarchyFilter'
import { EmptyPlaceholder } from '@shared/components/EmptyPlaceholder/EmptyPlaceholder'
import { Button } from '@ynput/ayon-react-components'
import type { SearchFilterRef } from '@ynput/ayon-react-components'
import type { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
import type { OpenMoveDialog } from '@shared/containers/MoveEntityDialog/types'
import SlicerPanelSummary from './SlicerPanelSummary'
import { getSearchMatchedRowIds } from '@shared/util'

const SLOT = 'slicer.menuItem'

const DropdownSkeleton = styled.div`
  height: 28px;
  border-radius: 4px;
  background: var(--md-sys-color-surface-container);
  width: 100px;
`

// the header's title: the dimension dropdown (or, collapsed, its name and the selection), and the
// hierarchy's sync button
const TitleRow = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-small);
  height: 100%;
  min-width: 0;
`

// the column is narrow: the dimension name shrinks rather than being pushed out
const PanelHeader = styled.div`
  .slicer-dropdown {
    flex: 0 1 auto;
    min-width: 48px;

    /* sized by its text: with the dropdown's 0 basis the label came out a few pixels short and
       was cut to "Hierarc…" with room to spare */
    .template-value > div {
      flex: 1 1 auto;
      min-width: 0;
    }
  }

  /* a collapsed panel shows its name and selection only */
  &.collapsed {
    cursor: pointer;

    .table-list-header-buttons {
      display: none;
    }
  }

  .collapse-toggle .icon {
    transition: transform 0.15s;
  }

  .collapse-toggle.collapsed .icon {
    transform: rotate(-90deg);
  }

  .power-feature .icon {
    color: var(--md-sys-color-tertiary);
  }
`

const SliceLabel = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-small);
  min-width: 0;
  flex: 0 1 auto;
  padding: 0 4px;

  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`

export const SPLIT_SLICER_OPTION = '__splitSlicer__'

type SlicerDropdownOption = SliceTypeField & { disabled?: boolean; disabledMessage?: string }

export interface SlicerPanelProps {
  panel: SlicePanelData
  // panels actually rendered; without a license the rest stay stored but must not
  // reserve slice types or ride along on counts
  visibleSlices: SlicePanelData[]
  sliceFields: SliceTypeField[]
  entityTypes?: string[]
  pinnedSliceType?: SliceType
  countsSource?: SlicerCountsSource | GetSlicerCountsSource
  onAddToList?: OnAddToList
  openMoveDialog: OpenMoveDialog
  splitEnabled?: boolean
  canCollapse?: boolean
  isPrimary?: boolean
  // undefined while the search box is closed
  search: string | undefined
  onSearchChange: (value: string | undefined) => void
}

export const SlicerPanel: FC<SlicerPanelProps> = ({
  panel,
  visibleSlices,
  sliceFields,
  entityTypes = ['task'],
  pinnedSliceType,
  countsSource,
  onAddToList,
  openMoveDialog,
  splitEnabled,
  canCollapse,
  isPrimary,
  search,
  onSearchChange,
}) => {
  const {
    SlicerDropdown,
    addSlicePanel,
    removeSlicePanel,
    collapsedPanels,
    togglePanelCollapsed,
    setPanelSliceType,
    getPanelSelection,
    setPanelSelection,
    getPanelExpanded,
    setPanelExpanded,
    onSliceTypeChange,
    isViewSyncPending,
    onOpenViewer,
    onAddToList: contextOnAddToList,
    page,
    getSliceSort,
    setSliceSort,
    hierarchyFilter,
    setHierarchyFilter,
    hideEmptyRows,
    setHideEmptyRows,
    projectName,
    setSearchMatchesByPanel,
  } = useSlicerContext()

  const { refetch } = useProjectFoldersContext()
  const { powerLicense, setPowerpackDialog } = usePowerpack()

  const rowSelection = getPanelSelection(panel.id)
  const expanded = getPanelExpanded(panel.id)

  const handleSelectionChange = (s: RowSelectionState) => {
    setPanelSelection(panel.id, s)
  }
  const handleExpandedChange = useCallback<React.Dispatch<React.SetStateAction<ExpandedState>>>(
    (value) => setPanelExpanded(panel.id, value),
    [setPanelExpanded, panel.id],
  )

  const resolvedCountsSource = useMemo(
    () => (typeof countsSource === 'function' ? countsSource(panel.sliceType) : countsSource),
    [countsSource, panel.sliceType],
  )
  // a sibling's field only rides along when its args match ours, i.e. same cache entry
  const sharedSliceTypes = useMemo(() => {
    const all = visibleSlices.map((s) => s.sliceType)
    if (typeof countsSource !== 'function') return all
    const key = (source?: SlicerCountsSource) => JSON.stringify([source?.entity, source?.args])
    const own = key(resolvedCountsSource)
    return all.filter((t) => t === panel.sliceType || key(countsSource(t)) === own)
  }, [countsSource, resolvedCountsSource, visibleSlices, panel.sliceType])
  const { counts, filled, complete, isSupported: hasCounts } = useSlicerCounts(
    resolvedCountsSource,
    panel.sliceType,
    sharedSliceTypes,
  )

  const handlePanelSliceTypeChange = useCallback<OnSliceTypeChange>(
    (newSliceType, pinCurrent) => {
      if (isPrimary) onSliceTypeChange(newSliceType, pinCurrent)
      else setPanelSliceType(panel.id, newSliceType)
    },
    [isPrimary, onSliceTypeChange, setPanelSliceType, panel.id],
  )

  const usedSliceTypes = useMemo(
    () => visibleSlices.filter((s) => s.id !== panel.id).map((s) => s.sliceType),
    [visibleSlices, panel.id],
  )

  const {
    sliceOptions,
    sliceType,
    handleSliceTypeChange,
    table: { data: allSliceTableData, isExpandable },
    sliceMap,
    isLoading: isLoadingSliceTableData,
  } = useTableDataBySlice({
    sliceFields,
    usedSliceTypes,
    entityTypes,
    counts,
    filled,
    countsComplete: complete,
    sliceType: panel.sliceType,
    onSliceTypeChange: handlePanelSliceTypeChange,
    sort: getSliceSort(panel.sliceType),
  })

  const isHierarchy = sliceType === 'hierarchy'

  // the hierarchy can be filtered like the other tables and sorted by a folder attribute (e.g. the
  // shots with a cut order, in cut order)
  // the attributes the user can read (the folder list leaves out the others' values)
  const { attributes } = useGlobalContext()
  const projectData = useContext(ProjectDataContext)
  const readableAttributes = projectData ? projectData.attribFields : attributes
  const folderAttributes = useMemo(
    () => readableAttributes.filter((attribute) => attribute.scope?.includes('folder')),
    [readableAttributes],
  )
  const folderFilter = isHierarchy && hasFolderFilter(hierarchyFilter) ? hierarchyFilter : undefined
  // the filter bar shows while a filter is set or after picking Filter folders
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const showFilter = isHierarchy && (isFilterOpen || !!folderFilter)
  const folderFilterRef = useRef<SearchFilterRef>(null)
  const handleFolderFilterChange = (filter: QueryFilter | undefined) => {
    setHierarchyFilter(filter)
    if (!filter) setIsFilterOpen(false)
  }
  const handleFilterClick = () => {
    if (showFilter && !folderFilter) return setIsFilterOpen(false)
    setIsFilterOpen(true)
    // the bar may only mount now
    setTimeout(() => folderFilterRef.current?.open())
  }

  const isCollapsed = !!canCollapse && collapsedPanels.includes(panel.id)
  const sliceOption = sliceOptions.find((option) => option.value === sliceType)
  const sliceTypeLabel = sliceOption?.label || sliceType

  const isSearching = search !== undefined
  const globalFilter = search ?? ''

  // a search looks through hidden rows too; sliceMap keeps every row for summary and labels
  const isHidingEmpty = hideEmptyRows && hasCounts && complete && !isSearching
  const sliceTableData = useMemo(
    () =>
      isHidingEmpty ? filterEmptySliceRows(allSliceTableData, rowSelection) : allSliceTableData,
    [isHidingEmpty, allSliceTableData, rowSelection],
  )
  const allRowsHidden = isHidingEmpty && !sliceTableData.length && !!allSliceTableData.length
  const tableData = useMemo(
    () => (folderFilter ? filterHierarchyRows(sliceTableData, folderFilter) : sliceTableData),
    [folderFilter, sliceTableData],
  )
  const noFolderMatches = !!folderFilter && !tableData.length && !!sliceTableData.length
  // the hierarchy panel is named after the tree, but what it lists is folders
  const searchSubject = isHierarchy ? 'Folders' : sliceTypeLabel

  // a value panel's search acts like selecting every row it leaves (useSlicerPanelSelections).
  // Rows still loading would read as no matches and empty the table, so wait for them.
  // keyed by content: the rows are rebuilt on count updates, the matches rarely change
  const searchMatchesKey = useMemo(() => {
    if (isHierarchy || isLoadingSliceTableData) return null
    return getSearchMatchedRowIds(sliceTableData, globalFilter)?.join('\n') ?? null
  }, [isHierarchy, isLoadingSliceTableData, sliceTableData, globalFilter])
  useEffect(() => {
    if (searchMatchesKey === null) return
    const ids = searchMatchesKey ? searchMatchesKey.split('\n') : []
    setSearchMatchesByPanel((prev) => ({ ...prev, [panel.id]: ids }))
    return () =>
      setSearchMatchesByPanel((prev) => {
        const rest = { ...prev }
        delete rest[panel.id]
        return rest
      })
  }, [searchMatchesKey, panel.id, setSearchMatchesByPanel])

  const hierarchyContextMenu = useHierarchyContextMenuItems(
    onAddToList || contextOnAddToList,
    sliceMap,
    onOpenViewer,
    openMoveDialog,
  )
  // items addons contribute (slicer.menuItem slot, @ynput/ayon-addon), for this slice type
  const { contributions: addonMenuContributions } = useContributions('slicer.menuItem')
  const addonMenuItems = useMemo(
    () =>
      addonMenuContributions.filter(
        (item) => !item.sliceTypes?.length || item.sliceTypes.includes(sliceType),
      ),
    [addonMenuContributions, sliceType],
  )
  const buildAddonItems = (
    menu: MenuKind,
    selectedIds: string[],
    position: MenuItemPosition = 'bottom',
  ) => {
    // the slot's example (Show slots) also shows without a selection
    const items = selectedIds.length ? addonMenuItems : addonMenuItems.filter(isExample)
    if (!items.length) return []
    const isHierarchy = sliceType === 'hierarchy'
    const selected = selectedIds.map((id) => {
      const row = sliceMap.get(id)
      const rowType = (row?.data as { entityType?: string } | undefined)?.entityType
      return {
        id,
        name: row?.name,
        label: row?.label || row?.name || undefined,
        // hierarchy rows are folders and tasks, like useHierarchyContextMenuItems reads them
        entityType: isHierarchy ? (rowType === 'task' ? 'task' : 'folder') : rowType,
      }
    })
    const entities = isHierarchy
      ? selected.map(({ id, name, entityType }) => ({
          id,
          entityType: entityType as string,
          projectName,
          name,
          label: sliceMap.get(id)?.label || undefined,
        }))
      : []
    const context = { projectName, sliceType, selected, entities, menu }
    // addon items are a section of their own
    const menuItems = menuItemsAt(items, position)
      .filter((item) => !item.in?.length || item.in.includes(menu))
      .map((item) => ({
        id: item.key,
        label: item.label,
        icon: item.icon,
        [menu === 'context' ? 'command' : 'onClick']: () => activateContribution(item, context),
        // a button in the panel's header too
        ...(menu === 'dropdown' && item.pinned && { isPinned: true }),
        ...contributionTags(item),
      }))
    return menuSection(menuItems)
  }
  // the right-clicked row, or the selection it is part of; the items' code loads when the menu opens
  const addonRowContextMenu =
    (position: MenuItemPosition): SimpleTableRowContextMenuBuilder =>
    (_e, { rowId, selectedRows }) => {
      if (position === 'top')
        addonMenuItems.forEach((item) => prefetchPiece(item.dialog || item.run))
      return buildAddonItems(
        'context',
        selectedRows.includes(rowId) ? selectedRows : [rowId],
        position,
      )
    }
  // addon items: `top` ones first, the rest after the slice's own items and above Delete
  const rowContextMenuBuilders = addonMenuItems.length
    ? [
        addonRowContextMenu('top'),
        ...(isHierarchy ? hierarchyContextMenu.rowContextMenuBuilders : []),
        addonRowContextMenu('bottom'),
        ...(isHierarchy ? [hierarchyContextMenu.deleteContextMenuBuilder] : []),
      ]
    : isHierarchy
    ? [
        ...hierarchyContextMenu.rowContextMenuBuilders,
        hierarchyContextMenu.deleteContextMenuBuilder,
      ]
    : []

  const unusedSliceTypes = useMemo(
    () =>
      sliceOptions
        .map((o) => o.value)
        .filter((value) => !visibleSlices.some((s) => s.sliceType === value)),
    [sliceOptions, visibleSlices],
  )
  const canSplit = !!splitEnabled && unusedSliceTypes.length > 0

  const dropdownOptions = useMemo(() => {
    const options: SlicerDropdownOption[] = sliceOptions.map((option) =>
      usedSliceTypes.includes(option.value)
        ? { ...option, disabled: true, disabledMessage: 'Already used by another panel' }
        : option,
    )
    if (canSplit) {
      options.push({ label: 'Split slicer', value: SPLIT_SLICER_OPTION, icon: 'splitscreen_add' })
    }
    return options
  }, [sliceOptions, usedSliceTypes, canSplit])

  const handleSplit = () => {
    if (!powerLicense) return setPowerpackDialog('slicer')
    addSlicePanel(unusedSliceTypes[0])
  }

  const sortMenuItem = useSortMenuItem({
    id: 'sort',
    options: getSliceSortOptions(sliceType),
    sections: getSliceSortSections(sliceType, folderAttributes),
    sort: getSliceSort(sliceType),
    onChange: (sort) => setSliceSort(sliceType, sort),
  })

  // one menu per panel, and the slice type can hold a dot (attrib.x)
  const menuId = `slicer-menu-${page}-${panel.id}`.replace(/[^\w-]/g, '-')

  // the pinned ones are header buttons too, the first on the right: in a narrow panel remove goes
  // first, then split, and the search stays the longest
  const dropdownSelection = Object.keys(rowSelection).filter((id) => rowSelection[id])
  const menuItems: TableListHeaderItem[] = [
    ...buildAddonItems('dropdown', dropdownSelection, 'top'),
    {
      id: 'search',
      label: `Search ${searchSubject}`,
      icon: 'search',
      isPinned: true,
      active: isSearching,
      buttonProps: { tooltip: isSearching ? 'Close search' : `Search ${searchSubject}` },
      onClick: () => onSearchChange(isSearching ? undefined : ''),
    },
    ...(canSplit && isPrimary
      ? [
          {
            id: 'split',
            label: 'Split slicer',
            icon: 'splitscreen_add',
            powerFeature: 'slicer' as const,
            isPinned: true,
            className: clsx({ 'power-feature': !powerLicense }),
            buttonProps: { tooltip: powerLicense ? 'Split slicer' : 'Power feature - Slicer' },
            onClick: handleSplit,
          },
        ]
      : []),
    ...(!isPrimary
      ? [
          {
            id: 'remove-panel',
            label: 'Remove panel',
            icon: 'close',
            isPinned: true,
            onClick: () => removeSlicePanel(panel.id),
          },
        ]
      : []),
    ...(isHierarchy
      ? [
          {
            id: 'hierarchy-filter',
            label: 'Filter folders',
            icon: 'filter_list',
            // while it filters, it is a highlighted header button
            isPinned: !!folderFilter,
            active: showFilter,
            buttonProps: { tooltip: 'Filter folders' },
            onClick: handleFilterClick,
          },
        ]
      : []),
    sortMenuItem,
    ...(hasCounts
      ? [
          { id: 'divider' },
          {
            id: 'hide-empty',
            label: 'Hide empty rows',
            icon: 'visibility_off',
            selected: hideEmptyRows,
            active: hideEmptyRows,
            isPinned: hideEmptyRows,
            buttonProps: { tooltip: 'Show empty rows' },
            onClick: () => setHideEmptyRows(!hideEmptyRows),
          },
        ]
      : []),
    ...buildAddonItems('dropdown', dropdownSelection),
  ]

  const handleDropdownChange = (value: (string | number)[]) => {
    const selected = String(value[0]) as SliceType
    if (selected === SPLIT_SLICER_OPTION) {
      handleSplit()
      return
    }
    handleSliceTypeChange(selected, !!isPrimary && pinnedSliceType === sliceType)
  }

  return (
    <Container>
      <PanelHeader
        className={clsx({ collapsed: isCollapsed })}
        // like vscode: the whole header of a collapsed panel opens it again
        onClick={isCollapsed ? () => togglePanelCollapsed(panel.id) : undefined}
      >
        <TableListHeader
          className="slicer-header"
          titleStart={
            canCollapse && (
              <HeaderButton
                icon="expand_more"
                className={clsx('collapse-toggle', { collapsed: isCollapsed })}
                data-tooltip={isCollapsed ? 'Expand panel' : 'Collapse panel'}
                data-tooltip-delay={0}
                onClick={(event) => {
                  event.stopPropagation()
                  togglePanelCollapsed(panel.id)
                }}
              />
            )
          }
          title={
            <TitleRow>
              {isCollapsed ? (
                // the dropdown cannot be used from a collapsed panel, but the dimension it
                // shows has to read the same as the dropdown does when open
                <>
                  <SliceLabel>
                    <span>{sliceTypeLabel}</span>
                  </SliceLabel>
                  <SlicerPanelSummary rowSelection={rowSelection} sliceMap={sliceMap} />
                </>
              ) : isViewSyncPending ? (
                <DropdownSkeleton />
              ) : (
                <SlicerDropdown
                  options={dropdownOptions}
                  value={[sliceType]}
                  sliceTypes={sliceFields.map((field) => field.value)}
                  onChange={(value) => handleDropdownChange(value)}
                  className={clsx('slicer-dropdown', {
                    'single-option': dropdownOptions.length === 1,
                  })}
                  data-tooltip={sliceTypeLabel}
                  disableOpen={dropdownOptions.length === 1}
                />
              )}
              {isHierarchy && (
                <SyncButton
                  topics={['entity.folder.created']}
                  onSync={async () => {
                    await refetch()
                  }}
                  hideWhenNoUpdates
                />
              )}
            </TitleRow>
          }
          menuItems={menuItems}
          menuId={menuId}
          moreButtonProps={{ className: 'slicer-menu', 'data-ayon-trigger': SLOT }}
          search={isCollapsed ? undefined : search}
          onSearch={onSearchChange}
          searchPasteList
        />
      </PanelHeader>
      {!isCollapsed && showFilter && (
        <SlicerHierarchyFilter
          ref={folderFilterRef}
          projectName={projectName}
          rows={allSliceTableData}
          folderAttributes={folderAttributes}
          filter={folderFilter}
          onChange={handleFolderFilterChange}
        />
      )}
      {!isCollapsed && (
        <SimpleTableProvider
          {...{
            rowSelection,
            onRowSelectionChange: handleSelectionChange,
            expanded,
            setExpanded: handleExpandedChange,
            data: sliceMap,
          }}
        >
          <SimpleTable
            data={tableData}
            isExpandable={isExpandable}
            isLoading={isLoadingSliceTableData || isViewSyncPending}
            forceUpdateTable={sliceType}
            globalFilter={globalFilter}
            rowIdPrefix={`slicer-${panel.id}`}
            onRename={
              isHierarchy
                ? (_id: string, row: Row<SimpleTableRow>) =>
                    hierarchyContextMenu.onRename(row.original)
                : undefined
            }
            renamingId={isHierarchy ? hierarchyContextMenu.renamingRow?.id : null}
            renameInitialValue={isHierarchy ? hierarchyContextMenu.renameInitialValue : undefined}
            onSubmitRename={
              isHierarchy ? (_id, value) => hierarchyContextMenu.onSubmitRename(value) : undefined
            }
            onCancelRename={isHierarchy ? hierarchyContextMenu.onCancelRename : undefined}
            onRowOptionClick={isHierarchy ? hierarchyContextMenu.onOptionClick : undefined}
            rowContextMenuBuilders={rowContextMenuBuilders}
            addonShortcuts={{ table: 'slicer', projectName }}
          />
          {noFolderMatches && (
            <EmptyPlaceholder
              className="compact"
              icon="filter_list_off"
              message="No folders match the filter"
            >
              <Button label="Clear filter" onClick={() => handleFolderFilterChange(undefined)} />
            </EmptyPlaceholder>
          )}
          {allRowsHidden && (
            <EmptyPlaceholder className="compact" icon="visibility_off" message="All rows are empty">
              <Button label="Show empty rows" onClick={() => setHideEmptyRows(false)} />
            </EmptyPlaceholder>
          )}
        </SimpleTableProvider>
      )}
    </Container>
  )
}

export default SlicerPanel
