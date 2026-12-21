import { useMemo, useRef, useEffect, CSSProperties, useCallback, UIEventHandler, FC } from 'react' // Added useCallback
import { TABLE_ID_ATTR } from './utils/tableOwnership'
import { useVirtualizer, VirtualItem, Virtualizer } from '@tanstack/react-virtual'
// TanStack Table imports
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getExpandedRowModel,
  filterFns,
  flexRender,
  Row,
  getSortedRowModel,
  Cell,
  Table,
  Header,
  HeaderGroup,
  RowData,
  ExpandedState,
} from '@tanstack/react-table'

// Utility imports
import clsx from 'clsx'

// Type imports
import type { EntityType, ParentColumnDefinition, TableRow } from './types/table'

// Component imports
import buildTreeTableColumns, {
  DefaultColumns,
  getColumnIcon,
  getNameColumnLabel,
  getParentColumnId,
  isEntityExpandable,
  isParentColumnReadOnly,
  TreeTableExtraColumn,
} from './buildTreeTableColumns'
import { insertExtraColumns } from './utils/insertExtraColumns'
import * as Styled from './ProjectTreeTable.styled'
import { RowDragHandleCellContent, ColumnHeaderMenu } from './components'
import { TableFooterRow } from './components/TableFooterRow'
import type { FieldStats } from '@shared/api'
import { getCommonPinningStyles, getColumnWidth } from './utils/pinningUtils'
import EmptyPlaceholder from '../../components/EmptyPlaceholder'
import InfoMessage from '@shared/components/InfoMessage/InfoMessage'
import { FilterErrorActions } from '@shared/components/FilterErrorActions/FilterErrorActions'
import HeaderActionButton from './components/HeaderActionButton'

// Context imports
import { useCellEditing } from './context/cell-editing'
import { useSelectionCellsContext } from './context/selection-cells'
import { ClipboardProvider } from './context/clipboard-context'
import { useSelectedRowsContext } from './context/selected-rows'
import { TableCellContext } from './context/table-cell'
import { useColumnSettingsContext } from './context/column-settings'
import { TableColumnDropIndicator } from './components/ColumnDropIndicator'
import {
  useMenuContext,
  useProjectContext,
  usePowerpack,
  setDetailsPanelTabForScope,
  useGlobalContext,
} from '@shared/context'
import {
  ROW_SELECTION_COLUMN_ID,
  DRAG_HANDLE_COLUMN_ID,
  ADD_COLUMN_BUTTON_SPACE,
  ADD_COLUMN_SLOT_ATTRIBUTE,
  COLUMNS_UNDER_SLOT_ATTRIBUTE,
} from './constants'

// Hook imports
import useCustomColumnWidthVars from './hooks/useCustomColumnWidthVars'
import useCellContextMenu, {
  HeaderLabel,
  ContextMenuItemConstructors,
} from './hooks/useCellContextMenu'
import useColumnVirtualization from './hooks/useColumnVirtualization'
import useKeyboardNavigation from './hooks/useKeyboardNavigation'
import useDynamicRowHeight from './hooks/useDynamicRowHeight'
import { useFetchListsMembership } from './hooks/useListsMembership'
import { LIST_COLUMN_IDS } from './utils/listColumns'

import { useProjectDataContext } from './context/project-data'

// Utility function imports
import { isGroupId } from './hooks/useBuildGroupByTableData'
import { CellId, getCellId, parseCellId, parseScopedColumnId } from './utils/cellUtils'
import { generateLoadingRows, generateDummyAttributes } from './utils/loadingUtils'
import { isEntityRestricted, isTargetReadOnly } from './utils/restrictedEntity'
import { createPortal } from 'react-dom'
import { applyMixedChange, Button, Icon } from '@ynput/ayon-react-components'
import { isEqual } from 'lodash'
import {
  ProjectTableAttribute,
  BuiltInFieldOptions,
  MainCountLabels,
  MainBreakdownFields,
  SummaryCellContentProps,
  IsAttribLocked,
} from './types'
import type { EnumItem } from '@shared/api'
import { ToggleExpandAll, useProjectTableContext, parseRowId } from './context/project-table'
import {
  checkColumnVisibility,
  resolveColumnVisibility,
  getEntityViewierIds,
  getReadOnlyLists,
  getTableFieldOptions,
  isFilterError,
  getFilterErrorMessage,
  getEntitiesLabelFromScopes,
} from './utils'
import { EntityUpdate } from './hooks/useUpdateTableData'
import { getEntityListValue, type ListChange } from './hooks/useMixedCellValues'

// dnd-kit imports
import {
  DragOverlay,
  useDndContext,
  type UniqueIdentifier,
  // Removed: DndContext, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, DragEndEvent, DragStartEvent, Active, Over, useSensor, useSensors
} from '@dnd-kit/core'
import type { NewEntityOpenConfig } from '@shared/containers/NewEntity/context/new-entity'
// import { restrictToVerticalAxis } from '@dnd-kit/modifiers'
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  horizontalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

import { useLoadModule } from '@shared/hooks/useLoadModule'
import { useAttributeEnums } from '@shared/hooks/useAttributeEnums'
import { EDIT_TRIGGER_CLASS } from './widgets/CellWidget'
import { toast } from 'react-toastify'
import { ColumnsConfig, getColumnConfig } from './types/columnConfig'
import { getEnumOptionVisual, getRequestErrorString, isEntityAttribLocked } from '@shared/util'
import { getFilmstripTarget } from '@shared/components/Filmstrip'
import { MAX_SORT_KEYS } from '@shared/util/sortingHelpers'
import type { AddonColumnMeta } from './addonColumns/addonColumnsHelpers'
import { AddonColumnDataScope } from './addonColumns/AddonColumns'
import { isTaskColumnId } from './taskColumns/taskColumnsHelpers'
import { TASK_COLUMN_SUMMARY_CALC, TaskColumnSummary } from './taskColumns/TaskColumnSummary'
import { DEFAULT_ROW_SCOPE, scopeHasRows } from './types/summaryTypes'
import { AddonCellShortcuts } from './addonShortcuts/AddonCellShortcuts'
import {
  useAddonColumnMenuItems,
  type GetAddonColumnMenuItems,
  type PrefetchAddonColumnMenuItems,
} from './addonColumnMenu/useAddonColumnMenuItems'
import { contributionTags } from '@ynput/ayon-addon/host'
import type { ProjectTablePage } from '@ynput/ayon-addon'

type CellUpdate = (
  entity: Omit<EntityUpdate, 'id'> & { id?: string },
  // columnId: the edited column when it is not the field's own column (folder_attrib_* on products)
  config?: { selection?: string[]; listChange?: ListChange; columnId?: string },
) => Promise<void>

// rendered while the powerpack summaries remote is unavailable (no license / old addon)
const SummaryCellContentFallback: FC<SummaryCellContentProps> = () => null

declare module '@tanstack/react-table' {
  // the type parameters must match the interface this merges into
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    // a column an addon contributes (tableColumn slot)
    addonColumn?: AddonColumnMeta
    // a task column: its task type, shown in the header
    taskColumn?: { name: string; icon?: string; color?: string }
  }
  interface TableMeta<TData extends RowData> {
    options?: BuiltInFieldOptions
    readOnly?: ProjectTreeTableProps['readOnly']
    isAttribLocked?: IsAttribLocked
    projectName?: string
    updateEntities?: CellUpdate
    toggleExpandAll?: ToggleExpandAll
    selection?: string[]
    columnsConfig?: ColumnsConfig
    loadingLinksEntityIds?: Set<string>
    // the anatomy's look for product types it does not define
    defaultProductType?: { icon?: string; color?: string }
    getAddonColumnMenuItems?: GetAddonColumnMenuItems
    prefetchAddonColumnMenuItems?: PrefetchAddonColumnMenuItems
  }
}

// a column an addon contributes: its header and cells tagged for the slot inspector
const addonColumnSlot = (meta: { addonColumn?: AddonColumnMeta } | undefined) =>
  meta?.addonColumn ? contributionTags(meta.addonColumn.contribution) : undefined

const matchesColumnId = (id: string, subscribers: string[]) => {
  return subscribers.some((sub) => {
    if (sub.includes('*')) {
      // Escape all regex special characters
      const escaped = sub.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      // Replace escaped '*' (\*) with regex '.*'
      const pattern = '^' + escaped.replace(/\\\*/g, '.*') + '$'
      const regex = new RegExp(pattern)
      return regex.test(id)
    }
    return id === sub
  })
}

export interface ProjectTreeTableProps extends React.HTMLAttributes<HTMLDivElement> {
  scope: string
  sliceId: string
  onScrollBottom?: React.HTMLAttributes<HTMLDivElement>['onScroll']
  onOpenNew?: (type: 'folder' | 'task', config?: NewEntityOpenConfig) => void
  readOnly?: (DefaultColumns | string)[]
  // attribute edits don't go to the entities (list values), so the entities' locked attributes
  // (a version's built-in ones) stay editable
  ignoreEntityAttribLocks?: boolean
  excludedColumns?: (DefaultColumns | string)[]
  excludedSorting?: (DefaultColumns | string)[]
  extraColumns?: TreeTableExtraColumn[]
  includeLinks?: boolean
  includeParents?: EntityType[]
  parentColumns?: ParentColumnDefinition[]
  isLoading?: boolean
  isExpandable?: boolean // if true, show the expand/collapse icons
  enableSorting?: boolean
  clientSorting?: boolean
  sortableRows?: boolean
  onRowReorder?: (active: UniqueIdentifier, over: UniqueIdentifier | null) => void // Adjusted type for active/over if needed, or keep as Active, Over
  dndActiveId?: UniqueIdentifier | null // Added prop
  columnsConfig?: ColumnsConfig // Configure column behavior (display, styling, etc.)
  showColumnSummaries?: boolean // render the fixed summary footer row
  fieldStats?: FieldStats[] // primary-entity stats (tasks/versions) feeding the footer
  groupFieldStats?: FieldStats[] // group-entity stats (folders/products) for the 'all' row scope
  fieldStatsLoading?: boolean // footer stats still loading - click-through shimmer over values
  fieldStatsError?: any // error fetching footer stats
  mainCountLabels?: MainCountLabels // labels for the main cell dual count (defaults folders/tasks)
  mainBreakdownFields?: MainBreakdownFields // subTypes the name summary breaks down by, per side
  onScrollBottomGroupBy?: (groupValue: string) => void // Handle scroll to bottom for grouped data
  contextMenuItems?: ContextMenuItemConstructors // Additional context menu items to merge with defaults
  onColumnVisibleChange?: (changes: Record<string, boolean>) => void
  onColumnVisibleChangeSubscribed?: string[]
  // called whenever the set of rows currently rendered in the viewport changes
  // (entity ids, not row ids - group suffixes are stripped)
  onVisibleRowsChange?: (entityIds: string[]) => void
  // scrolls this row into view once it is in the table, then calls onScrolledToRow
  scrollToRowId?: string | null
  onScrolledToRow?: (rowId: string) => void
  // rows to highlight (e.g. just created), by entity id: when the highlight started (Date.now())
  highlightedRows?: Map<string, number>
  // the page, for addon contributions to the table (table.shortcut)
  addonPage?: ProjectTablePage
  pt?: {
    container?: React.HTMLAttributes<HTMLDivElement>
    head?: Partial<TableHeadProps>
  }
}

export const ProjectTreeTable = ({
  scope,
  sliceId,
  onScroll,
  onScrollBottom, // when the user scrolls to the bottom of the table, this callback is called
  onOpenNew,
  readOnly,
  ignoreEntityAttribLocks,
  excludedColumns,
  excludedSorting,
  extraColumns,
  includeLinks,
  includeParents,
  parentColumns,
  isLoading: isLoadingProp,
  isExpandable,
  enableSorting = true,
  clientSorting = false,
  sortableRows = false,
  onRowReorder,
  dndActiveId, // Destructure new prop
  columnsConfig,
  showColumnSummaries = false,
  fieldStats,
  groupFieldStats,
  fieldStatsLoading,
  fieldStatsError,
  mainCountLabels,
  mainBreakdownFields,
  onScrollBottomGroupBy, // Destructure new prop for group-by load more
  contextMenuItems: propsContextMenuItems, // Additional context menu items from props
  onColumnVisibleChange,
  onColumnVisibleChangeSubscribed,
  onVisibleRowsChange,
  scrollToRowId,
  onScrolledToRow,
  highlightedRows,
  addonPage,
  pt,
  ...props
}: ProjectTreeTableProps) => {
  const {
    columnVisibility,
    columnPinning,
    columnOrder,
    columnSizing,
    setAllColumns,
    sorting,
    sortingOnChange,
    columnPinningOnChange,
    columnSizingOnChange,
    defaultColumnVisibility,
    columnVisibilityOnChange,
    columnOrderOnChange,
    groupBy,
    columnSummaries,
    updateColumnSummary,
    columnSummaryScopes,
    updateColumnSummaryScope,
    columnSummaryFormats,
    updateColumnSummaryFormat,
    columnSummaryHidden,
    updateColumnSummaryHidden,
  } = useColumnSettingsContext()
  const { productTypes, projectName, ...projectInfo } = useProjectContext()

  const {
    tableData,
    attribFields,
    entitiesMap,
    users,
    isLoading: isLoadingData,
    error,
    softError,
    softErrorAction,
    isInitialized,
    expanded,
    updateExpanded,
    toggleExpandAll,
    showHierarchy,
    isFlatFolderView,
    fetchNextPage,
    scopes, // or entityTypes
    getEntityById,
    getRowById,
    onResetView,
    overrideGroupBy,
    loadingLinksEntityIds,
    queryFilters,
    tableId,
  } = useProjectTableContext()
  const isGrouping = !!groupBy || !!overrideGroupBy

  const filterError = isFilterError(error, queryFilters)
  const filterErrorMessage = getFilterErrorMessage(getEntitiesLabelFromScopes(scopes))

  // Parent (folder/product) summary scope only applies when those entities are
  // actually on screen: hierarchy view, grouping by a parent entity, or the
  // Products tab's product tree (product parent rows -> 'product' in scopes).
  const groupField = overrideGroupBy?.id ?? groupBy?.id
  const groupFieldId = Array.isArray(groupField) ? groupField[0] : groupField
  const parentScopeApplicable =
    showHierarchy ||
    ['hierarchy', 'folder', 'product'].includes(groupFieldId ?? '') ||
    scopes.includes('product')

  const { writableFields } = useProjectDataContext()

  // Options are only resolved for attributes the table can show: a hidden column never fetches
  const enumAttribRequest = useMemo(() => {
    const groupAttrib = groupFieldId?.startsWith('attrib.')
      ? groupFieldId.slice('attrib.'.length)
      : undefined

    return attribFields
      .filter(
        (field) =>
          field.name === groupAttrib ||
          checkColumnVisibility(columnVisibility, `attrib_${field.name}`, defaultColumnVisibility),
      )
      .map((field) => field.name)
  }, [attribFields, columnVisibility, defaultColumnVisibility, groupFieldId])

  const resolvedAttribFields = useAttributeEnums(attribFields, {
    projectName,
    request: enumAttribRequest,
  })

  const isLoading = isLoadingProp || isLoadingData

  const {
    statuses = [],
    folderTypes = [],
    taskTypes = [],
    tags = [],
    linkTypes = [],
  } = projectInfo || {}
  const options: BuiltInFieldOptions = useMemo(
    () =>
      getTableFieldOptions({
        users,
        statuses,
        folderTypes,
        taskTypes,
        productTypes,
        tags,
        scopes,
      }),
    [users, statuses, folderTypes, taskTypes, scopes, tags],
  )

  // Power Pack before #141 reads assignee avatars as url strings
  const summaryFieldOptions: BuiltInFieldOptions = useMemo(
    () => ({
      ...options,
      assignee: options.assignee.map((o) => ({ ...o, icon: getEnumOptionVisual(o).img ?? o.icon })),
    }),
    [options],
  )

  //The virtualizer needs to know the scrollable container element
  const tableContainerRef = useRef<HTMLDivElement>(null)
  // reference of how many rows are currently rendered in the table
  const tableRowsCountRef = useRef(0)

  // Selection context
  const { registerGrid } = useSelectionCellsContext()

  // generate loading attrib and rows
  const { loadingAttrib, loadingRows } = useMemo(() => {
    // count the number of children in tbody
    const tableRowsCount = tableContainerRef.current?.querySelectorAll('tbody tr').length || 0
    const loadingAttrib = generateDummyAttributes()
    const loadingRows = generateLoadingRows(
      showHierarchy && tableData.length > 0
        ? Math.min(tableRowsCount, 50)
        : groupBy
        ? Math.max(tableRowsCountRef.current, 50)
        : 50,
    )

    return { loadingAttrib, loadingRows }
  }, [])

  const showLoadingRows = !isInitialized || isLoading

  // Format readonly columns and attributes
  const { readOnlyColumns, readOnlyAttribs } = useMemo(
    () => getReadOnlyLists(attribFields, writableFields, readOnly),
    [attribFields, writableFields, readOnly],
  )
  // paste skips the read-only attributes and parent columns
  const pasteReadOnly = useMemo(
    () => [
      ...readOnlyAttribs,
      ...(parentColumns || [])
        .filter((definition) => isParentColumnReadOnly(definition, readOnlyColumns))
        .map(getParentColumnId),
    ],
    [readOnlyAttribs, parentColumns, readOnlyColumns],
  )

  const isAdmin = !!useGlobalContext().user?.data?.isAdmin
  // attributes that can't be edited on this row's entity, whatever the column
  const isAttribLocked: IsAttribLocked = useCallback(
    (entityType, attribName) =>
      !ignoreEntityAttribLocks &&
      isEntityAttribLocked(
        entityType,
        attribFields.find((attrib) => attrib.name === attribName),
        isAdmin,
      ),
    [ignoreEntityAttribLocks, attribFields, isAdmin],
  )

  const { selectedCells } = useSelectionCellsContext()
  const { updateEntities } = useCellEditing()

  const handleCellUpdate: CellUpdate = useCallback(
    async (entity, config) => {
      const { selection = [], listChange, columnId } = config || {}
      const { field, value, isAttrib } = entity
      const fieldColumnId =
        columnId ||
        (isAttrib
          ? `attrib_${field}`
          : ['folderType', 'taskType', 'productType'].includes(field)
          ? 'subType'
          : field)
      const isFieldColumn = (colId?: string) => colId === fieldColumnId
      // a parent column (folder_status, folder_attrib_*) edits the row's parent, not the row's entity
      const { scope } = parseScopedColumnId(fieldColumnId)
      // an editor closed by clicking another cell saves after that click has moved the selection,
      // so the edit only applies to the selection while the edited cell is still part of it
      const isEditedCellSelected = [...selectedCells].some((cellId) => {
        const { colId, rowId } = parseCellId(cellId) || {}
        return rowId === entity.rowId && isFieldColumn(colId)
      })
      const entitiesToUpdate: EntityUpdate[] = []
      // the entity a selected cell edits, once each (rows under the same parent share it)
      const updatedIds = new Set<string>()
      const getCellTarget = (rowId: string) => {
        const parent = scope === 'primary' ? undefined : getRowById(rowId)?.parents?.[scope]
        const own = scope === 'primary' ? getEntityById(rowId) : undefined
        const data = parent || own
        const id = parent ? parent.id : own?.entityId
        if (!data || !id || updatedIds.has(id)) return undefined
        if (isAttrib && isAttribLocked(data.entityType, field)) return undefined
        updatedIds.add(id)
        return { data, update: { rowId, id, type: data.entityType, entityData: parent } }
      }
      if (listChange) {
        // each cell keeps its own values, plus or minus the changed ones
        for (const cellId of listChange.cellIds) {
          const { rowId } = parseCellId(cellId) || {}
          const target = rowId ? getCellTarget(rowId) : undefined
          if (!target) continue
          const currentValue = getEntityListValue(target.data, fieldColumnId)
          const nextValue = applyMixedChange(currentValue, listChange)
          if (isEqual(currentValue, nextValue)) continue
          entitiesToUpdate.push({ ...target.update, field, value: nextValue, isAttrib })
        }
      } else if (!selection?.length || !isEditedCellSelected) {
        entitiesToUpdate.push({ ...entity, id: entity.id || entity.rowId })
      } else {
        // update all the selected cells with the same columnId
        for (const cellId of selectedCells) {
          const { colId, rowId } = parseCellId(cellId) || {}
          if (!rowId || !isFieldColumn(colId)) continue
          const target = getCellTarget(rowId)
          if (target) entitiesToUpdate.push({ ...target.update, field, value, isAttrib })
        }
      }

      if (!entitiesToUpdate.length) {
        console.warn('No entities to update, skipping updateEntities call.')
        toast.warn('No entities to update.')
        return
      }

      await updateEntities(entitiesToUpdate, true)
    },
    [updateEntities, getEntityById, selectedCells, isAttribLocked, getRowById],
  )

  const columnAttribs = useMemo(
    () => (isInitialized ? resolvedAttribFields : loadingAttrib),
    [resolvedAttribFields, loadingAttrib, isInitialized],
  )

  const getNameLabelHeader = () => {
    return getNameColumnLabel(scopes)
  }

  // keyed by content: callers may pass a new array each render, and rebuilding the columns
  // gives every cell a new component type, so React remounts the whole table body
  const includeParentsKey = includeParents?.join(',')
  const stableIncludeParents = useMemo(() => includeParents, [includeParentsKey])
  // the columns only sort by these options; the cells get the others (e.g. tags) from the table
  // meta, so a tag added to the project doesn't remount the table (and close a cell's editor)
  const columnOptionsKey = JSON.stringify([options.status, options.folderType, options.taskType])
  const columnOptions = useMemo(() => options, [columnOptionsKey])

  const builtColumns = useMemo(
    () =>
      buildTreeTableColumns({
        scopes,
        attribs: columnAttribs,
        links: linkTypes,
        includeLinks,
        includeParents: stableIncludeParents,
        showHierarchy,
        isFlatFolderView,
        options: columnOptions,
        excluded: excludedColumns,
        excludedSorting,
        groupBy,
        nameLabel: getNameLabelHeader(),
        parentColumns,
      }),
    [
      scopes,
      JSON.stringify(columnAttribs), // columnAttribs is unstable between renders
      showHierarchy,
      isFlatFolderView,
      isExpandable,
      columnOptions,
      linkTypes,
      includeLinks,
      stableIncludeParents,
      parentColumns,
      excludedColumns,
      excludedSorting,
      groupBy,
    ],
  )

  const columns = useMemo(() => {
    const baseColumns = insertExtraColumns(builtColumns, extraColumns)

    if (sortableRows && enableSorting) {
      return [
        {
          id: DRAG_HANDLE_COLUMN_ID,
          header: () => null,
          cell: () => null, // Content rendered by TableBodyRow
          size: 24,
          minSize: 24,
          maxSize: 24,
          enableResizing: false,
          enableSorting: false,
          enableHiding: false,
          enablePinning: false, // Programmatically pinned
        },
        ...baseColumns,
      ]
    }
    return baseColumns
  }, [builtColumns, extraColumns, sortableRows, enableSorting])

  // Extra columns placed after another column follow it, also in a saved column order. They are
  // always shown and not saved in the column settings (visibility, order).
  const placedColumns = useMemo(
    () => (extraColumns || []).filter((c) => c.after && c.column.id),
    [extraColumns],
  )
  const placedColumnIds = useMemo(
    () => new Set(placedColumns.map((c) => c.column.id as string)),
    [placedColumns],
  )
  const resolvedColumnOrder = useMemo(() => {
    if (!columnOrder.length || !placedColumns.length) return columnOrder
    const order = columnOrder.filter((id) => !placedColumnIds.has(id))
    for (const { column, after } of placedColumns) {
      const index = order.indexOf(after as string)
      if (index >= 0) order.splice(index + 1, 0, column.id as string)
    }
    return order
  }, [columnOrder, placedColumns, placedColumnIds])

  // Keep ColumnSettingsProvider's allColumns ref up to date
  useEffect(() => {
    const ids = columns.map((c) => c.id!).filter((id) => id && !placedColumnIds.has(id))
    setAllColumns(ids)
  }, [columns, setAllColumns, placedColumnIds])

  const resolvedColumnVisibility = useMemo(() => {
    const merged = { ...columnVisibility }
    placedColumnIds.forEach((id) => (merged[id] = true))
    const explicitVisibility: Record<string, boolean | undefined> = {}
    columns.forEach((col) => {
      // @ts-ignore
      if (col.id) explicitVisibility[col.id] = col.visible
    })
    return resolveColumnVisibility(
      merged,
      columns.map((c) => c.id as string).filter(Boolean),
      defaultColumnVisibility,
      explicitVisibility,
    )
  }, [columnVisibility, defaultColumnVisibility, columns, placedColumnIds])

  const {
    getColumnMenuItems: getAddonColumnMenuItems,
    prefetchColumnMenuItems: prefetchAddonColumnMenuItems,
  } = useAddonColumnMenuItems(addonPage)

  const table = useReactTable({
    data: showLoadingRows ? loadingRows : tableData,
    columns,
    defaultColumn: {
      minSize: 50,
      size: 150,
    },
    enableRowSelection: true, //enable row selection for all rows
    getRowId: (row) => row.id,
    enableSubRowSelection: false, //disable sub row selection
    getSubRows: (row) => row.subRows,
    getRowCanExpand: () => !!isExpandable || showHierarchy || isFlatFolderView || isGrouping,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    filterFromLeafRows: true,
    // EXPANDABLE
    onExpandedChange: updateExpanded,
    // SORTING
    enableSorting,
    getSortedRowModel: getSortedRowModel(),
    sortDescFirst: false,
    maxMultiSortColCount: MAX_SORT_KEYS,
    manualSorting: !clientSorting,
    onSortingChange: sortingOnChange,
    columnResizeMode: 'onChange',
    onColumnPinningChange: columnPinningOnChange,
    onColumnSizingChange: columnSizingOnChange,
    onColumnVisibilityChange: columnVisibilityOnChange,
    onColumnOrderChange: columnOrderOnChange,
    // @ts-ignore
    filterFns,
    state: {
      expanded,
      sorting,
      columnPinning: (() => {
        const leftPins: string[] = []
        if (sortableRows) {
          leftPins.push(DRAG_HANDLE_COLUMN_ID)
        }
        leftPins.push(ROW_SELECTION_COLUMN_ID)

        // Add other unique pins from context, ensuring they are not the programmatic ones
        const contextLeftPins = (columnPinning.left || []).filter(
          (id) => id !== DRAG_HANDLE_COLUMN_ID && id !== ROW_SELECTION_COLUMN_ID,
        )
        leftPins.push(...contextLeftPins)
        // Remove duplicates just in case, though filter should handle it
        const uniqueLeftPins = [...new Set(leftPins)]

        return {
          left: uniqueLeftPins,
          right: columnPinning.right,
        }
      })(),
      columnSizing,
      columnVisibility: resolvedColumnVisibility,
      columnOrder: resolvedColumnOrder,
    },
    meta: {
      projectName,
      options,
      readOnly: readOnlyColumns,
      isAttribLocked,
      updateEntities: handleCellUpdate,
      toggleExpandAll,
      loadMoreRows: fetchNextPage,
      selection: Array.from(selectedCells),
      columnsConfig,
      loadingLinksEntityIds,
      defaultProductType: projectInfo.anatomy?.product_base_types?.default,
      getAddonColumnMenuItems,
      prefetchAddonColumnMenuItems,
    },
  })

  // TODO: when there is data (like in error) then we have infinite rendering

  const { rows } = table.getRowModel()

  // update the tableRowsCountRef with the current number of rows
  useEffect(() => {
    tableRowsCountRef.current = rows.length
  }, [rows.length])

  // Register grid structure with selection context when rows or columns change
  useEffect(() => {
    if (!rows.length) return
    const rowIds = rows.map((row) => row.id)
    const colIds = table.getVisibleLeafColumns().map((col) => col.id)
    const colIdsSortedByPinning = [...colIds].sort((a, b) => {
      if (ROW_SELECTION_COLUMN_ID === b) return 1
      const colA = columnPinning.left?.includes(a) ? 0 : 1
      const colB = columnPinning.left?.includes(b) ? 0 : 1
      return colA - colB
    })

    registerGrid(rowIds, colIdsSortedByPinning)
  }, [rows, table.getVisibleLeafColumns(), columnPinning, ROW_SELECTION_COLUMN_ID, registerGrid])

  const visibleColumns = table.getVisibleLeafColumns()

  // Use the column virtualization hook
  const { columnVirtualizer, virtualPaddingLeft, virtualPaddingRight } = useColumnVirtualization({
    visibleColumns,
    tableContainerRef,
    columnPinning,
    columnSizing,
    columnOrder: resolvedColumnOrder,
  })

  // Track column visibility changes for subscribed columns
  const prevVisibleRef = useRef<Record<string, boolean>>({})
  const virtualItems = columnVirtualizer.getVirtualItems()

  // Subscribe to column visibility changes
  useEffect(() => {
    if (!onColumnVisibleChange || !onColumnVisibleChangeSubscribed?.length) return

    const visibleColumnIds = new Set(virtualItems.map((item) => visibleColumns[item.index]?.id))
    const changes: Record<string, boolean> = {}
    let hasChanged = false

    // We only care about columns that match the subscription patterns
    const subscribedColumns = table
      .getAllLeafColumns()
      .filter((col) => matchesColumnId(col.id, onColumnVisibleChangeSubscribed))

    subscribedColumns.forEach((col) => {
      const isVisible = visibleColumnIds.has(col.id)
      if (prevVisibleRef.current[col.id] !== isVisible) {
        changes[col.id] = isVisible
        hasChanged = true
        prevVisibleRef.current[col.id] = isVisible
      }
    })

    if (hasChanged) {
      onColumnVisibleChange(changes)
    }
  }, [virtualItems, onColumnVisibleChange, onColumnVisibleChangeSubscribed, visibleColumns, table])

  const columnSizeVars = useCustomColumnWidthVars(table, columnSizing)

  // Summary footer is a powerpack feature.
  // popup hidden for now: also expose `setPowerpackDialog, isLoading: isLicenseLoading`
  const { powerLicense } = usePowerpack()
  const [RemoteSummaryCellContent, { isLoaded: isFooterLoaded, isLoading: isFooterModuleLoading }] =
    useLoadModule<FC<SummaryCellContentProps>>({
      addon: 'powerpack',
      remote: 'views',
      module: 'SummaryCellContent',
      fallback: SummaryCellContentFallback,
      skip: !showColumnSummaries || !powerLicense,
    })
  // Free-user upsell row hidden for now (too many power-feature prompts); keep for later.
  // Render the row as soon as the module is loading or loaded (not on load failure),
  // so skeletons show during the load instead of the row popping in late.
  const summariesEnabled =
    showColumnSummaries &&
    powerLicense &&
    (isFooterLoaded || isFooterModuleLoading) &&
    !!rows.length
  // Full skeleton only while the remote module itself is loading (no cell to
  // render yet). Stats loading is handled per-cell so the footer stays clickable.
  const footerModuleLoading = isFooterModuleLoading || !isFooterLoaded

  // Unique selected entities for the footer's "N selected" count, deduped by
  // entityId (group headers / load-more rows excluded). Marked cells win: when
  // any cell is selected we count only those and ignore checkbox row-selection;
  // whole-row selection counts on its own.
  const selectedRowCount = useMemo(() => {
    const cellEntities = new Set<string>()
    const rowEntities = new Set<string>()
    for (const cellId of selectedCells) {
      const { rowId, colId } = parseCellId(cellId) || {}
      if (!rowId || isGroupId(rowId)) continue

      const id = getEntityById(rowId)?.entityId
      if (!id) continue
      if (colId === ROW_SELECTION_COLUMN_ID) rowEntities.add(id)
      else cellEntities.add(id)
    }
    return cellEntities.size || rowEntities.size
  }, [selectedCells, getEntityById])
  // only show the upsell once the license check resolves, so licensed users
  // don't see the bolt flash before the addon loads
  // const showSummaryPowerFeature = !isLicenseLoading && !powerLicense

  // Calculate dynamic row height based on user setting from Customize panel
  const { getRowHeight, defaultRowHeight, rowHeightsKey } = useDynamicRowHeight()

  const attribByField = useMemo(() => {
    return resolvedAttribFields.reduce((acc: Record<string, EnumItem[]>, attrib) => {
      if (attrib.data?.enum?.length) {
        acc[attrib.name] = attrib.data?.enum
      }
      return acc
    }, {})
  }, [resolvedAttribFields])

  const rowOrderIds = useMemo(() => tableData.map((row) => row.id), [tableData])
  // Get column IDs for drag-and-drop from context columnOrder (exclude non-draggable columns)
  // This ensures SortableContext items match what the drag handlers use
  const columnOrderIds = useMemo(() => {
    return columnOrder.filter(
      (id) => id !== DRAG_HANDLE_COLUMN_ID && id !== ROW_SELECTION_COLUMN_ID,
    )
  }, [columnOrder])

  const draggedRowData = useMemo(() => {
    if (!dndActiveId || !sortableRows) return null // Use dndActiveId
    return tableData.find((r) => r.id === dndActiveId) // Use dndActiveId
  }, [dndActiveId, tableData, sortableRows])

  const lastScrollTopRef = useRef(0)

  const combinedScrollHandler: UIEventHandler<HTMLDivElement> = useCallback(
    (e) => {
      // Call the original onScroll if provided
      onScroll?.(e)

      // horizontal scroll must not load more rows
      const scrollTop = e.currentTarget.scrollTop
      if (scrollTop === lastScrollTopRef.current) return
      lastScrollTopRef.current = scrollTop

      if (onScrollBottom) {
        const containerRefElement = e.currentTarget
        // When not grouping (or when hierarchy+slicer relies on tasksList), we trigger standard fetchNextPage
        // The table itself handles showing tasks.
        if (containerRefElement && !groupBy && (!showHierarchy || !isFlatFolderView)) {
          const { scrollHeight, clientHeight } = containerRefElement
          //once the user has scrolled within 500px of the bottom of the table, fetch more data if we can
          if (scrollHeight - scrollTop - clientHeight < 500 && !isLoading) {
            onScrollBottom(e)
          }
        }
      }

      if (onScrollBottomGroupBy && groupBy) {
        const { top, bottom } = e.currentTarget.getBoundingClientRect()
        const loadMore = Array.from(
          e.currentTarget.querySelectorAll<HTMLElement>('.load-more'),
        ).find((el) => {
          const rect = el.getBoundingClientRect()
          return rect.bottom > top && rect.top - bottom < 500
        })
        const groupValue = loadMore?.dataset.group
        if (groupValue) {
          onScrollBottomGroupBy(groupValue)
        }
      }
    },
    [onScroll, onScrollBottom, onScrollBottomGroupBy, showHierarchy, groupBy, isLoading],
  )

  // marks the container while columns are scrolled under the trailing add column slot; set on
  // the element directly so scrolling does not re-render the rows
  useEffect(() => {
    const container = tableContainerRef.current
    if (!container) return
    const update = () => {
      const { scrollLeft, clientWidth, scrollWidth } = container
      container.toggleAttribute(
        COLUMNS_UNDER_SLOT_ATTRIBUTE,
        scrollLeft + clientWidth < scrollWidth - 1,
      )
    }
    update()
    container.addEventListener('scroll', update, { passive: true })
    // the table resizes with its columns, the container with the page
    const observer = new ResizeObserver(update)
    observer.observe(container)
    const tableEl = container.querySelector('table')
    if (tableEl) observer.observe(tableEl)
    return () => {
      container.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [])

  const tableUiContent = (
    <ClipboardProvider
      entitiesMap={entitiesMap}
      columnEnums={{ ...options, ...attribByField }}
      columnReadOnly={pasteReadOnly}
      isAttribLocked={isAttribLocked}
      visibleColumns={visibleColumns}
    >
      {addonPage && <AddonCellShortcuts page={addonPage} containerRef={tableContainerRef} />}
      <Styled.TableWrapper {...props}>
        <Styled.TableContainer
          ref={tableContainerRef}
          {...{ [TABLE_ID_ATTR]: tableId }}
          style={{ height: '100%', padding: 0 }}
          onScroll={combinedScrollHandler}
          {...pt?.container}
          data-column-dnd-container
          className={clsx(
            'table-container',
            {
              resizing: table.getState().columnSizingInfo.isResizingColumn,
            },
            pt?.container?.className,
          )}
        >
          <table
            style={{
              display: 'grid',
              borderCollapse: 'collapse',
              userSelect: 'none',
              ...columnSizeVars,
              width: table.getTotalSize() + ADD_COLUMN_BUTTON_SPACE,
              cursor: table.getState().columnSizingInfo.isResizingColumn ? 'col-resize' : undefined,
              // stretch tbody to the container so the column dividers fill the empty
              // space below the rows; also pins the summary footer to the bottom
              minHeight: '100%',
              gridTemplateRows: 'auto 1fr auto',
            }}
          >
            <TableHead
              columnVirtualizer={columnVirtualizer}
              table={table}
              virtualPaddingLeft={virtualPaddingLeft}
              virtualPaddingRight={virtualPaddingRight}
              isLoading={isLoading}
              readOnlyColumns={readOnlyColumns}
              sortableRows={sortableRows}
              columnOrderIds={columnOrderIds}
              {...pt?.head}
            />
            <TableBody
              columnVirtualizer={columnVirtualizer}
              table={table}
              tableContainerRef={tableContainerRef}
              virtualPaddingLeft={virtualPaddingLeft}
              virtualPaddingRight={virtualPaddingRight}
              showHierarchy={showHierarchy}
              attribs={resolvedAttribFields}
              onOpenNew={onOpenNew}
              rowOrderIds={rowOrderIds}
              sortableRows={sortableRows}
              error={error}
              isFilterError={filterError}
              filterErrorMessage={filterErrorMessage}
              isLoading={isLoading}
              isGrouping={isGrouping}
              getRowHeight={getRowHeight}
              defaultRowHeight={defaultRowHeight}
              rowHeightsKey={rowHeightsKey}
              onResetView={onResetView}
              contextMenuItems={propsContextMenuItems}
              onVisibleRowsChange={onVisibleRowsChange}
              scrollToRowId={scrollToRowId}
              onScrolledToRow={onScrolledToRow}
              highlightedRows={highlightedRows}
            />
            {summariesEnabled && !error && (
              <TableFooterRow
                columnVirtualizer={columnVirtualizer}
                table={table}
                virtualPaddingLeft={virtualPaddingLeft}
                virtualPaddingRight={virtualPaddingRight}
                isLoading={footerModuleLoading}
                statsLoading={!!fieldStatsLoading}
                error={fieldStatsError}
                // Free-user upsell hidden for now; keep for later:
                // onClick={showSummaryPowerFeature ? () => setPowerpackDialog('columnSummaries') : undefined}
                renderCellContent={(columnId) => {
                  const summary = (overrides?: Partial<SummaryCellContentProps>) => (
                    <RemoteSummaryCellContent
                      columnId={columnId}
                      attribs={resolvedAttribFields}
                      fieldStats={fieldStats}
                      groupFieldStats={groupFieldStats}
                      calc={columnSummaries[columnId]}
                      onCalcChange={(calc) => updateColumnSummary(columnId, calc)}
                      format={columnSummaryFormats[columnId]}
                      onFormatChange={(format) => updateColumnSummaryFormat(columnId, format)}
                      scope={columnSummaryScopes[columnId]}
                      onScopeChange={(scope) => updateColumnSummaryScope(columnId, scope)}
                      hiddenItems={columnSummaryHidden[columnId]}
                      onHiddenItemsChange={(hidden) => updateColumnSummaryHidden(columnId, hidden)}
                      mainCountLabels={mainCountLabels}
                      fieldOptions={summaryFieldOptions}
                      parentScopeApplicable={parentScopeApplicable}
                      selectedCount={selectedRowCount}
                      mainBreakdownFields={mainBreakdownFields}
                      {...overrides}
                    />
                  )
                  const taskType = table.getColumn(columnId)?.columnDef.meta?.taskColumn
                  if (!taskType) return summary()
                  // A task column sums up its tasks' statuses: the status column's summary, on
                  // the column's tasks only, shown until its Tasks toggle is switched off. Its
                  // settings are kept under the column's own id.
                  const calc = columnSummaries[columnId] ?? TASK_COLUMN_SUMMARY_CALC
                  const scope = columnSummaryScopes[columnId] ?? DEFAULT_ROW_SCOPE
                  return (
                    <TaskColumnSummary
                      taskType={taskType.name}
                      enabled={calc !== 'none' && scopeHasRows(scope)}
                    >
                      {(stats) =>
                        summary({
                          columnId: 'status',
                          calc,
                          fieldStats: stats,
                          groupFieldStats: undefined,
                          parentScopeApplicable: false,
                        })
                      }
                    </TaskColumnSummary>
                  )
                }}
                // Power feature cell for community users (hidden for now), shows a bolt hint in the name column:
                // renderCellContent={(columnId) =>
                //   showSummaryPowerFeature && columnId === 'name' ? (
                //     <Styled.SummaryPowerFeature>
                //       <Icon icon="bolt" filled />
                //       Summaries
                //     </Styled.SummaryPowerFeature>
                //   ) : null
                // }
              />
            )}
          </table>
        </Styled.TableContainer>
        {softError && (
          <Styled.SoftErrorBanner>
            <InfoMessage variant="warning" message={softError} action={softErrorAction} />
          </Styled.SoftErrorBanner>
        )}
      </Styled.TableWrapper>
    </ClipboardProvider>
  )

  // Render DragOverlay if sortableRows and dndActiveId is present
  const dragOverlayPortal =
    sortableRows &&
    dndActiveId &&
    createPortal(
      <DragOverlay dropAnimation={null}>
        {draggedRowData
          ? (() => {
              const overlayRowInstance = table.getRowModel().rows.find((r) => r.id === dndActiveId)
              if (!overlayRowInstance) return null

              const tableWidth = table.getTotalSize()

              return (
                <table
                  style={{
                    width: tableWidth,
                    borderCollapse: 'collapse',
                    backgroundColor: 'var(--md-sys-color-surface-container-high)',
                    boxShadow: '0 0 10px rgba(0,0,0,0.2)',
                    ...columnSizeVars,
                  }}
                >
                  <tbody>
                    <Styled.TR style={{ display: 'flex', userSelect: 'none' }}>
                      {virtualPaddingLeft ? (
                        <td style={{ display: 'flex', width: virtualPaddingLeft }} />
                      ) : null}
                      {columnVirtualizer.getVirtualItems().map((vc) => {
                        const cell = overlayRowInstance.getVisibleCells()[vc.index]
                        if (!cell) return null

                        const cellStyleBase: CSSProperties = {
                          ...getCommonPinningStyles(cell.column),
                          width: getColumnWidth(cell.column.id),
                          display: 'flex',
                          alignItems: 'center',
                          height: defaultRowHeight,
                        }

                        if (cell.column.id === DRAG_HANDLE_COLUMN_ID) {
                          return (
                            <Styled.TD
                              key={`overlay-drag-${cell.id}`}
                              style={{ ...cellStyleBase, justifyContent: 'center' }}
                              className={clsx(cell.column.id)}
                            >
                              <Icon icon="drag_handle" /> {/* Static icon */}
                            </Styled.TD>
                          )
                        }
                        return (
                          <TD
                            cell={cell}
                            cellId={`overlay-${getCellId(overlayRowInstance.id, cell.column.id)}`}
                            rowId={overlayRowInstance.id}
                            key={`overlay-cell-${cell.id}`}
                            showHierarchy={showHierarchy}
                          />
                        )
                      })}
                      {virtualPaddingRight ? (
                        <td style={{ display: 'flex', width: virtualPaddingRight }} />
                      ) : null}
                    </Styled.TR>
                  </tbody>
                </table>
              )
            })()
          : null}
      </DragOverlay>,
      document.body,
    )

  if (sortableRows) {
    return (
      <>
        {tableUiContent}
        {dragOverlayPortal}
        <ColumnDragOverlay table={table} />
        <TableColumnDropIndicator />
      </>
    )
  } else {
    return (
      <>
        {tableUiContent}
        <ColumnDragOverlay table={table} />
        <TableColumnDropIndicator />
      </>
    )
  }
}

/**
 * Isolated component for column drag overlay.
 * This prevents the entire table from re-rendering on every drag frame.
 */
interface ColumnDragOverlayProps {
  table: Table<TableRow>
}

const ColumnDragOverlay = ({ table }: ColumnDragOverlayProps) => {
  const { active } = useDndContext()

  // Only process if dragging a column
  const isColumnDrag = active?.data?.current?.type === 'column'
  const activeColumnId = isColumnDrag ? (active?.id as string) : null

  const draggedColumnHeader = useMemo(() => {
    if (!activeColumnId) return null
    return table.getHeaderGroups()[0]?.headers.find((h) => h.id === activeColumnId) || null
  }, [activeColumnId, table])

  if (!activeColumnId || !draggedColumnHeader) return null

  return createPortal(
    <DragOverlay dropAnimation={null}>
      <Styled.HeaderCell
        style={{
          width: draggedColumnHeader.column.getSize(),
          backgroundColor: 'var(--md-sys-color-surface-container-high)',
          boxShadow: '0 0 10px rgba(0,0,0,0.2)',
          display: 'flex',
          alignItems: 'center',
          minHeight: 34,
        }}
      >
        <Styled.TableCellContent className="bold header">
          {flexRender(
            draggedColumnHeader.column.columnDef.header,
            draggedColumnHeader.getContext(),
          )}
        </Styled.TableCellContent>
      </Styled.HeaderCell>
    </DragOverlay>,
    document.body,
  )
}

interface TableHeadProps extends React.HTMLAttributes<HTMLTableSectionElement> {
  columnVirtualizer: Virtualizer<HTMLDivElement, HTMLTableCellElement>
  table: Table<TableRow>
  virtualPaddingLeft: number | undefined
  virtualPaddingRight: number | undefined
  isLoading: boolean
  readOnlyColumns?: string[]
  sortableRows?: boolean
  columnOrderIds: string[]
}

const TableHead = ({
  columnVirtualizer,
  table,
  virtualPaddingLeft,
  virtualPaddingRight,
  isLoading,
  readOnlyColumns,
  sortableRows,
  columnOrderIds,
  ...props
}: TableHeadProps) => {
  return (
    <Styled.TableHeader {...props}>
      {table.getHeaderGroups().map((headerGroup) => (
        <TableHeadRow
          key={headerGroup.id}
          columnVirtualizer={columnVirtualizer}
          headerGroup={headerGroup}
          virtualPaddingLeft={virtualPaddingLeft}
          virtualPaddingRight={virtualPaddingRight}
          isLoading={isLoading}
          readOnlyColumns={readOnlyColumns}
          sortableRows={sortableRows}
          columnOrderIds={columnOrderIds}
        />
      ))}
    </Styled.TableHeader>
  )
}

interface TableHeadRowProps {
  columnVirtualizer: Virtualizer<HTMLDivElement, HTMLTableCellElement>
  headerGroup: HeaderGroup<TableRow>
  virtualPaddingLeft: number | undefined
  virtualPaddingRight: number | undefined
  isLoading: boolean
  readOnlyColumns?: string[]
  sortableRows?: boolean
  columnOrderIds: string[]
}

const TableHeadRow = ({
  columnVirtualizer,
  headerGroup,
  virtualPaddingLeft,
  virtualPaddingRight,
  isLoading,
  readOnlyColumns,
  sortableRows,
  columnOrderIds,
}: TableHeadRowProps) => {
  const virtualColumns = columnVirtualizer.getVirtualItems()

  return (
    <Styled.ColumnHeader key={headerGroup.id} style={{ display: 'flex' }}>
      {virtualPaddingLeft ? (
        //fake empty column to the left for virtualization scroll padding
        <th style={{ display: 'flex', width: virtualPaddingLeft }} />
      ) : null}
      <SortableContext items={columnOrderIds} strategy={horizontalListSortingStrategy}>
        {virtualColumns.map((virtualColumn) => {
          const header = headerGroup.headers[virtualColumn.index]
          // Exclude certain columns from being draggable
          const isDraggable =
            header.id !== DRAG_HANDLE_COLUMN_ID && header.id !== ROW_SELECTION_COLUMN_ID

          return (
            <TableHeadCell
              key={header.id}
              header={header}
              isLoading={isLoading}
              isReadOnly={readOnlyColumns?.includes(header.id)}
              canSort={header.column.getCanSort()}
              canFilter={header.column.getCanFilter()}
              canHide={header.column.getCanHide()}
              canPin={header.column.getCanPin()}
              canResize={header.column.getCanResize()}
              sortableRows={sortableRows}
              isDraggable={isDraggable}
            />
          )
        })}
      </SortableContext>
      {virtualPaddingRight ? (
        //fake empty column to the right for virtualization scroll padding
        <th style={{ display: 'flex', width: virtualPaddingRight }} />
      ) : null}
      <Styled.AddColumnSlot
        {...{ [ADD_COLUMN_SLOT_ATTRIBUTE]: '' }}
        style={{ width: ADD_COLUMN_BUTTON_SPACE }}
      />
    </Styled.ColumnHeader>
  )
}

// the default thumbnail column is narrower than its label, so its header is an icon
const THUMBNAIL_HEADER_MIN_WIDTH = 84

// a header cut short by its column shows the full label on hover
const showLabelIfTruncated = (event: React.MouseEvent<HTMLElement>) => {
  const el = event.currentTarget
  if (el.scrollWidth > el.clientWidth) el.dataset.tooltip = el.textContent || ''
  else delete el.dataset.tooltip
}

const TableHeadLabel = ({ header }: { header: Header<TableRow, unknown> }) => {
  const { column } = header
  const label = column.columnDef.header
  if (typeof label !== 'string') return <>{flexRender(label, header.getContext())}</>

  if (column.id === 'thumbnail' && column.getSize() < THUMBNAIL_HEADER_MIN_WIDTH) {
    return <Icon icon={getColumnIcon(column.id)} data-tooltip={label} />
  }

  const taskColumn = column.columnDef.meta?.taskColumn

  return (
    <>
      {taskColumn?.icon && <Icon icon={taskColumn.icon} style={{ color: taskColumn.color }} />}
      <Styled.HeaderLabel onMouseOver={showLabelIfTruncated}>{label}</Styled.HeaderLabel>
    </>
  )
}

interface TableHeadCellProps {
  header: Header<TableRow, unknown>
  isLoading: boolean
  canSort?: boolean
  canFilter?: boolean
  canHide?: boolean
  canPin?: boolean
  canResize?: boolean
  isReadOnly?: boolean
  sortableRows?: boolean
  isDraggable?: boolean
}

const TableHeadCell = ({
  header,
  isLoading,
  canFilter,
  canHide,
  canSort,
  canPin,
  canResize,
  isReadOnly,
  sortableRows,
  isDraggable = true,
}: TableHeadCellProps) => {
  const { column } = header
  const columnConfig = getColumnConfig(
    header.getContext().table.options.meta?.columnsConfig,
    column.id,
  )
  const headerIcon = columnConfig?.headerIcon
  const extraMenuItems = columnConfig?.menuItems
  const sorting = column.getIsSorted()
  const menuId = `column-header-menu-${column.id}`
  const { menuOpen } = useMenuContext()
  const isOpen = menuOpen === menuId
  const { columnPinning, sorting: sortingState, updateSorting } = useColumnSettingsContext()

  // toggle sort via the same direct updateSorting call the Customize panel uses;
  // routing through TanStack's onSortingChange did not apply under manualSorting.
  // a plain click sorts by this column only, shift+click keeps the other sort keys
  const handleToggleSort = (event: React.MouseEvent) => {
    const current = sortingState?.find((s) => s.id === column.id)
    if (event.shiftKey && sortingState?.length) {
      const next = !current
        ? [...sortingState, { id: column.id, desc: false }]
        : !current.desc
        ? sortingState.map((s) => (s.id === column.id ? { ...s, desc: true } : s))
        : sortingState.filter((s) => s.id !== column.id)
      if (next.length <= MAX_SORT_KEYS) updateSorting(next)
      return
    }
    const next = !current
      ? [{ id: column.id, desc: false }]
      : !current.desc
      ? [{ id: column.id, desc: true }]
      : []
    updateSorting(next)
  }

  // with several sort keys, show where this column comes in the order
  const sortIndex = (sortingState?.length ?? 0) > 1 ? column.getSortIndex() : -1

  // Check if this column is pinned
  const isThisColumnPinned = columnPinning.left?.includes(column.id) || false

  // useSortable for column drag-and-drop
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: column.id,
    data: { type: 'column', isPinned: isThisColumnPinned },
    disabled: !isDraggable,
  })

  // Build drag styles
  const getDragStyle = (): CSSProperties => {
    if (isDragging) {
      return {
        transform: CSS.Translate.toString(transform!),
        transition,
        visibility: 'hidden',
        zIndex: 200,
      }
    }
    return {}
  }

  // a task column's header carries its task type's colour
  const taskColumnColor = column.columnDef.meta?.taskColumn?.color

  // Prevent drag when clicking action buttons
  const preventDragFromActions = {
    onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
    onMouseDown: (e: React.MouseEvent) => e.stopPropagation(),
  }

  return (
    <Styled.HeaderCell
      ref={setNodeRef}
      data-column-id={column.id}
      {...addonColumnSlot(column.columnDef.meta)}
      className={clsx(header.id, 'shimmer-dark', {
        loading: isLoading,
        pinned: !!column.getIsPinned(),
        'last-pinned-left': column.getIsPinned() === 'left' && column.getIsLastColumn('left'),
        resizing: column.getIsResizing(),
        dragging: isDragging,
        draggable: isDraggable,
        'task-column': !!taskColumnColor,
      })}
      key={header.id}
      style={{
        ...getCommonPinningStyles(column),
        width: getColumnWidth(column.id),
        ...getDragStyle(),
        ...(taskColumnColor && ({ '--task-type-color': taskColumnColor } as CSSProperties)),
      }}
    >
      {header.isPlaceholder ? null : (
        <Styled.TableCellContent
          className={clsx('bold', 'header')}
          {...(isDraggable ? { ...attributes, ...listeners } : {})}
        >
          <TableHeadLabel header={header} />
          {headerIcon && <Icon icon={headerIcon.icon} data-tooltip={headerIcon.tooltip} />}
          {isReadOnly && (
            <Icon icon="lock" data-tooltip={'You only have permission to read this column.'} />
          )}

          <Styled.HeaderButtons className="actions" $isOpen={isOpen} {...preventDragFromActions}>
            {/* Column drag handle */}

            {(canHide || canPin || canSort || !!extraMenuItems?.length) && (
              <ColumnHeaderMenu
                className="header-menu"
                header={header}
                canHide={canHide}
                canPin={canPin}
                canSort={canSort}
                extraMenuItems={extraMenuItems}
                isResizing={column.getIsResizing()}
                menuId={menuId}
                isOpen={isOpen}
              />
            )}

            {/* COLUMN SORTING */}
            {canSort && (
              <HeaderActionButton
                icon="sort"
                className={clsx('sort-button', { visible: sorting })}
                style={{
                  transform: sorting === 'asc' ? 'rotate(180deg) scaleX(-1)' : 'none',
                }}
                onClick={handleToggleSort}
                selected={!!column.getIsSorted()}
              />
            )}
            {canSort && sortIndex > -1 && (
              <Styled.SortIndex className="sort-index">{sortIndex + 1}</Styled.SortIndex>
            )}

            {/* COLUMN PINNING - only show on pinned columns (exclude selection column) */}
            {column.getIsPinned() &&
              column.id !== ROW_SELECTION_COLUMN_ID &&
              column.id !== DRAG_HANDLE_COLUMN_ID && (
                <HeaderActionButton
                  icon="push_pin"
                  className={clsx('pin-button', 'visible')}
                  onClick={() => column.pin(false)}
                  selected
                />
              )}
          </Styled.HeaderButtons>
          {canResize && (
            <Styled.ResizedHandler
              {...{
                onDoubleClick: () => column.resetSize(),
                onMouseDown: (e: React.MouseEvent) => {
                  e.stopPropagation()
                  header.getResizeHandler()(e)
                },
                onTouchStart: header.getResizeHandler(),
                onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
                className: clsx('resize-handle', {
                  resizing: column.getIsResizing(),
                }),
              }}
            />
          )}
        </Styled.TableCellContent>
      )}
      {columnConfig?.groupEdge && <Styled.GroupEdge className={columnConfig.groupEdge} />}
    </Styled.HeaderCell>
  )
}

interface TableBodyProps {
  columnVirtualizer: Virtualizer<HTMLDivElement, HTMLTableCellElement>
  table: Table<TableRow>
  tableContainerRef: React.RefObject<HTMLDivElement>
  showHierarchy: boolean
  virtualPaddingLeft: number | undefined
  virtualPaddingRight: number | undefined
  attribs: ProjectTableAttribute[]
  onOpenNew?: (type: 'folder' | 'task', config?: NewEntityOpenConfig) => void
  rowOrderIds: UniqueIdentifier[]
  sortableRows: boolean
  error?: string
  isFilterError?: boolean
  filterErrorMessage?: string
  isLoading: boolean
  isGrouping: boolean
  getRowHeight: (row: TableRow) => number
  defaultRowHeight: number
  rowHeightsKey: string
  onResetView?: () => void
  contextMenuItems?: ContextMenuItemConstructors
  onVisibleRowsChange?: (entityIds: string[]) => void
  scrollToRowId?: string | null
  onScrolledToRow?: (rowId: string) => void
  highlightedRows?: Map<string, number>
}

const TableBody = ({
  columnVirtualizer,
  table,
  tableContainerRef,
  showHierarchy,
  virtualPaddingLeft,
  virtualPaddingRight,
  attribs,
  onOpenNew,
  rowOrderIds,
  sortableRows,
  error,
  isFilterError: filterError,
  filterErrorMessage,
  isLoading,
  isGrouping,
  getRowHeight,
  defaultRowHeight,
  rowHeightsKey,
  onResetView,
  contextMenuItems,
  onVisibleRowsChange,
  scrollToRowId,
  onScrolledToRow,
  highlightedRows,
}: TableBodyProps) => {
  const headerLabels = useMemo(() => {
    const allColumns = table.getAllColumns()
    const headers = allColumns
      .map((col) => {
        const headerId = col.id
        const header = col.columnDef.header
        if (typeof header === 'string' || typeof header === 'number') {
          return { label: header, id: headerId }
        }
        return null
      })
      .filter(Boolean)

    return headers as HeaderLabel[]
  }, [table.getAllColumns()])

  const cellContextMenuHook = useCellContextMenu({
    attribs,
    onOpenNew,
    headerLabels,
    contextMenuItems,
  })

  const handleTableBodyContextMenu = cellContextMenuHook.handleTableBodyContextMenu

  const { rows } = table.getRowModel()

  const rowVirtualizer = useVirtualizer<HTMLDivElement, HTMLTableRowElement>({
    count: rows.length,
    estimateSize: (index) => {
      // Calculate dynamic row height based on specific row data
      const row = rows[index]
      return row ? getRowHeight(row.original) : defaultRowHeight
    },
    getScrollElement: () => tableContainerRef.current,
    //measure dynamic row height, except in firefox because it measures table border height incorrectly
    measureElement:
      typeof window !== 'undefined' && navigator.userAgent.indexOf('Firefox') === -1
        ? (element) => element?.getBoundingClientRect().height
        : undefined,
    overscan: 5,
  })

  // rows measured before all heights changed (e.g. every row made tall) keep their old height
  // until they are on screen again, which leaves the offsets and the total wrong meanwhile
  useEffect(() => {
    rowVirtualizer.measure()
  }, [rowHeightsKey, rowVirtualizer])

  const virtualRows = rowVirtualizer.getVirtualItems()

  // row numbers count only the rows the selection column can select (not group headers or
  // "load more" rows), so they run without gaps
  const rowNumbers = useMemo(() => {
    let count = 0
    return rows.map((row) => (row.original.group || row.original.metaType ? undefined : ++count))
  }, [rows])

  // Notify the consumer whenever the set of rendered (visible) entity ids changes,
  // so data fetching can be scoped to what's actually on screen. Only fires when
  // the resolved id list actually differs, to avoid spamming updates on every
  // render (rowVirtualizer.getVirtualItems() returns a new array each call).
  const prevVisibleRowIdsRef = useRef<string>('')
  useEffect(() => {
    if (!onVisibleRowsChange) return

    const ids = virtualRows
      .map((virtualRow) => rows[virtualRow.index] && parseRowId(rows[virtualRow.index].id))
      .filter(Boolean) as string[]
    const uniqueIds = Array.from(new Set(ids))
    const key = uniqueIds.join(',')

    if (key === prevVisibleRowIdsRef.current) return
    prevVisibleRowIdsRef.current = key

    onVisibleRowsChange(uniqueIds)
  }, [virtualRows, rows, onVisibleRowsChange])

  const { projectName } = useProjectContext()
  const visibleLeafColumns = table.getVisibleLeafColumns()
  // the entities of the rows on screen, for data fetched per table rather than per cell
  const visibleEntities = virtualRows.flatMap((virtualRow) => {
    const row = rows[virtualRow.index]?.original
    return row && !row.group && !row.metaType && !row.isLoading ? [row.primary] : []
  })
  const isListsColumnShown = visibleLeafColumns.some((column) =>
    LIST_COLUMN_IDS.includes(column.id),
  )
  useFetchListsMembership({
    projectName,
    enabled: isListsColumnShown,
    entities: isListsColumnShown ? visibleEntities : [],
  })

  useEffect(() => {
    if (!scrollToRowId) return
    const index = rows.findIndex((row) => row.id === scrollToRowId)
    if (index === -1) return
    rowVirtualizer.scrollToIndex(index, { align: 'center' })
    onScrolledToRow?.(scrollToRowId)
  }, [scrollToRowId, rows, rowVirtualizer, onScrolledToRow])

  // Memoize the measureElement callback
  const measureRowElement = useCallback(
    (node: HTMLTableRowElement | null) => {
      if (node) {
        rowVirtualizer.measureElement(node)
      }
    },
    [rowVirtualizer],
  )

  useKeyboardNavigation()

  // vertical column lines painted behind the rows so they extend into the empty
  // space between the last row and the summary footer
  const columnDividerLefts = useMemo(() => {
    const lefts: string[] = []
    const sizeVars: string[] = []
    for (let i = 0; i < visibleLeafColumns.length - 1; i++) {
      const column = visibleLeafColumns[i]
      sizeVars.push(`var(--col-${column.id}-size)`)
      lefts.push(`calc((${sizeVars.join(' + ')}) * 1px)`)
    }
    return lefts
  }, [visibleLeafColumns])

  const tbodyContent = (
    <tbody
      style={{
        minHeight: `${rowVirtualizer.getTotalSize()}px`,
        position: 'relative',
        display: 'grid',
      }}
      onContextMenu={handleTableBodyContextMenu}
    >
      <Styled.ColumnDividers aria-hidden>
        {columnDividerLefts.map((left, i) => (
          <div key={i} style={{ left }} />
        ))}
      </Styled.ColumnDividers>
      {virtualRows.map((virtualRow) => {
        const row = rows[virtualRow.index] as Row<TableRow>
        // Add a check for row existence to prevent potential errors if data is out of sync
        if (!row) {
          console.warn('Virtualized row data not found for index:', virtualRow.index)
          return null
        }
        return (
          <TableBodyRow
            key={row.id} // stable per-row identity; dnd-kit matches on row.id via SortableContext, not this key
            row={row}
            showHierarchy={showHierarchy}
            visibleCells={row.getVisibleCells()}
            virtualColumns={columnVirtualizer.getVirtualItems()}
            paddingLeft={virtualPaddingLeft}
            paddingRight={virtualPaddingRight}
            rowRef={measureRowElement}
            dataIndex={virtualRow.index}
            rowNumber={rowNumbers[virtualRow.index]}
            offsetTop={virtualRow.start}
            sortableRows={sortableRows}
            isGrouping={isGrouping}
            rowHeight={getRowHeight(row.original)}
            highlightedSince={highlightedRows?.get(parseRowId(row.id))}
          />
        )
      })}
    </tbody>
  )

  if (error) {
    return (
      tableContainerRef.current &&
      createPortal(
        <Styled.AnimatedEmptyPlaceholder>
          {filterError ? (
            <EmptyPlaceholder message={filterErrorMessage} icon="filter_alt_off">
              {onResetView && (
                <Button
                  variant="filled"
                  label="Reset filters"
                  icon="replay"
                  onClick={onResetView}
                />
              )}
              <FilterErrorActions errorMessage={getRequestErrorString(error)} />
            </EmptyPlaceholder>
          ) : (
            <EmptyPlaceholder message="No items found" error={error}>
              {onResetView && (
                <Button
                  variant="filled"
                  label="Reset filters"
                  icon="replay"
                  onClick={onResetView}
                />
              )}
            </EmptyPlaceholder>
          )}
        </Styled.AnimatedEmptyPlaceholder>,
        tableContainerRef.current,
      )
    )
  }

  if (!rows.length && !isLoading) {
    return (
      tableContainerRef.current &&
      createPortal(
        <Styled.AnimatedEmptyPlaceholder>
          <EmptyPlaceholder message="No items found">
            {onResetView && (
              <Button variant="filled" label="Reset filters" icon="replay" onClick={onResetView} />
            )}
          </EmptyPlaceholder>
        </Styled.AnimatedEmptyPlaceholder>,
        tableContainerRef.current,
      )
    )
  }

  // addon columns get their values for the rows on screen (tableColumn slot)
  const body = (
    <AddonColumnDataScope columns={visibleLeafColumns} entities={visibleEntities}>
      {tbodyContent}
    </AddonColumnDataScope>
  )

  if (sortableRows) {
    return (
      <SortableContext items={rowOrderIds} strategy={verticalListSortingStrategy}>
        {body}
      </SortableContext>
    )
  } else {
    return body
  }
}

interface TableBodyRowProps {
  row: Row<TableRow>
  showHierarchy: boolean
  visibleCells: Cell<TableRow, unknown>[]
  virtualColumns: VirtualItem[]
  paddingLeft: number | undefined
  paddingRight: number | undefined
  rowRef: (node: HTMLTableRowElement | null) => void
  dataIndex: number
  rowNumber?: number
  offsetTop: number
  sortableRows: boolean
  isGrouping: boolean
  rowHeight: number
  highlightedSince?: number
}

const TableBodyRow = ({
  row,
  showHierarchy,
  visibleCells,
  virtualColumns,
  paddingLeft,
  paddingRight,
  rowRef,
  dataIndex,
  rowNumber,
  offsetTop,
  sortableRows,
  isGrouping = false,
  rowHeight,
  highlightedSince,
}: TableBodyRowProps) => {
  const sortable = sortableRows ? useSortable({ id: row.id }) : null

  // the highlight animation starts when the row mounts or gets the highlight: a row scrolled out of
  // view and back in continues where it was instead of starting again
  const highlightOffset = useMemo(
    () => (highlightedSince === undefined ? undefined : Date.now() - highlightedSince),
    [highlightedSince],
  )

  // Track actual DOM element node
  const rowHtmlElementRef = useRef<HTMLTableRowElement | null>(null)

  const combinedRef = useCallback(
    (node: HTMLTableRowElement | null) => {
      rowHtmlElementRef.current = node
      if (sortable) {
        sortable.setNodeRef(node)
      }
      // rowRef for virtualizer measurement
      // only measure if not actively being transformed by dnd-kit
      if (!(sortable && sortable.isDragging)) {
        rowRef(node)
      }
    },
    [sortable, rowRef],
  )

  // Attempt to combine dnd-kit transform with virtualizer's offsetTop
  const style: CSSProperties = {
    position: 'absolute', // Use absolute positioning for virtualized items
    top: offsetTop, // Position based on virtualizer's calculation (virtualRow.start)
    left: 0, // Span full width of the relative parent (tbody)
    right: 0, // Span full width
    height: rowHeight, // Use dynamic row height
    zIndex: sortable && sortable.isDragging ? 0 : 1, // Ensure dragged item is above others
    display: 'flex', // Styled.TR is display:flex
    transform:
      sortable && sortable.transform ? CSS.Transform.toString(sortable.transform) : undefined, // Apply dnd-kit's transform for drag effect
    transition: sortable && sortable.transition ? sortable.transition : undefined,
    visibility: sortable && sortable.isDragging ? 'hidden' : 'visible', // Hide the row being dragged
    ...(highlightOffset !== undefined && {
      ['--highlight-offset' as string]: `-${highlightOffset}ms`,
    }),
  }

  return (
    <Styled.TR
      ref={combinedRef}
      data-index={dataIndex} //needed for dynamic row height measurement
      style={style}
      className={clsx({
        'group-row': row.original.group,
        highlighted: highlightOffset !== undefined,
      })}
    >
      {paddingLeft ? (
        //fake empty column to the left for virtualization scroll padding
        <td style={{ display: 'flex', width: paddingLeft }} />
      ) : null}
      {virtualColumns.map((vc) => {
        const cell = visibleCells[vc.index]
        if (!cell) return null // Should not happen in normal circumstances

        const cellId = getCellId(row.id, cell.column.id)

        if (cell.column.id === DRAG_HANDLE_COLUMN_ID) {
          return (
            <Styled.TD
              key={cell.id}
              style={{
                ...getCommonPinningStyles(cell.column),
                width: getColumnWidth(cell.column.id),
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                height: rowHeight,
                pointerEvents: 'all',
                cursor: 'grab',
              }}
              className={clsx(cell.column.id, {
                'last-pinned-left':
                  cell.column.getIsPinned() === 'left' && cell.column.getIsLastColumn('left'),
              })}
              onMouseDown={(e) => e.stopPropagation()} // Prevent selection interference
              onMouseOver={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
              }}
            >
              <RowDragHandleCellContent
                attributes={sortable?.attributes}
                listeners={sortable?.listeners}
              />
            </Styled.TD>
          )
        }
        return (
          <TD
            cell={cell}
            cellId={cellId}
            rowId={row.id}
            key={cell.id}
            showHierarchy={showHierarchy}
            sortableRows={sortableRows}
            rowHeight={rowHeight}
            rowNumber={rowNumber}
          />
        )
      })}

      {paddingRight ? (
        //fake empty column to the right for virtualization scroll padding
        <td style={{ display: 'flex', width: paddingRight }} />
      ) : null}
      <TrailingCell row={row} rowHeight={rowHeight} />
    </Styled.TR>
  )
}

// the space of the header's add column slot: same width, row background
const TrailingCell = ({ row, rowHeight }: { row: Row<TableRow>; rowHeight: number }) => {
  const { isRowSelected } = useSelectedRowsContext()
  const isGroup = !!row.original.group

  return (
    <Styled.TrailingCell
      aria-hidden
      className={clsx({
        'selected-row': isRowSelected(row.id),
        expandable:
          !isGroup &&
          row.getCanExpand() &&
          !!row.originalSubRows &&
          isEntityExpandable(row.original.primary.entityType),
        'group-header': isGroup,
      })}
      style={{ width: ADD_COLUMN_BUTTON_SPACE, height: rowHeight }}
    />
  )
}

interface TableCellProps {
  cell: Cell<TableRow, unknown>
  cellId: string
  rowId: string
  className?: string
  showHierarchy: boolean
  sortableRows?: boolean
  rowHeight?: number
  rowNumber?: number
}

const TD = ({
  cell,
  rowId,
  cellId,
  className,
  showHierarchy,
  sortableRows,
  rowHeight,
  rowNumber,
  ...props
}: TableCellProps) => {
  const { getEntityById, onOpenPlayer, isRowReadOnly, readOnly } = useProjectTableContext()

  const {
    isCellSelected,
    isCellFocused,
    startSelection,
    extendSelection,
    endSelection,
    selectCell,
    focusCell,
    getCellBorderClasses,
    clearSelection,
    selectedCells,
    setSelectedCells,
    setAnchorCell,
    setFocusedCellId,
  } = useSelectionCellsContext()

  const { isRowSelected } = useSelectedRowsContext()

  const { isEditing, setEditingCellId, editingCellId } = useCellEditing()

  const borderClasses = getCellBorderClasses(cellId)

  const isPinned = cell.column.getIsPinned()
  const isLastLeftPinnedColumn = isPinned === 'left' && cell.column.getIsLastColumn('left')
  const isRowSelectionColumn = cell.column.id === ROW_SELECTION_COLUMN_ID
  const isGroup = !!cell.row.original.group
  const isMultipleSelected = selectedCells.size > 1
  const columnConfig = getColumnConfig(
    cell.getContext().table.options.meta?.columnsConfig,
    cell.column.id,
  )
  const cellMark = cell.row.original.cellMarks?.[cell.column.id]
  const rowReadOnly = isRowReadOnly(cell.row.id)
  // only the selection column shows the row number, so other cells don't re-render when rows shift
  const cellRowNumber = isRowSelectionColumn ? rowNumber : undefined
  const cellContext = useMemo(
    () => ({ mark: cellMark, isRowReadOnly: rowReadOnly, rowNumber: cellRowNumber }),
    [cellMark, rowReadOnly, cellRowNumber],
  )

  // a press on the drag handle of a selected cell, which selects on mouseup unless it drags
  const handleClickRef = useRef<{ additive: boolean; range: boolean } | null>(null)

  return (
    <Styled.TD
      {...props}
      {...addonColumnSlot(cell.column.columnDef.meta)}
      tabIndex={0}
      $isLastPinned={isLastLeftPinnedColumn} // is this column the last pinned column? Custom styling for borders.
      className={clsx(
        cell.column.id,
        {
          selected: isCellSelected(cellId),
          focused: isCellFocused(cellId),
          editing: isEditing(cellId),
          'last-pinned-left': isLastLeftPinnedColumn,
          'selected-row': isRowSelected(rowId),
          // only where the table expands rows: a flat list of folders is not grouped
          expandable:
            !isGroup &&
            cell.row.getCanExpand() &&
            !!cell.row.originalSubRows &&
            isEntityExpandable(cell.row.original.primary.entityType),
          'group-header': isGroup,
          'multiple-selected': isMultipleSelected,
          'table-readonly': readOnly,
        },
        className,
        ...borderClasses,
      )}
      style={{
        ...getCommonPinningStyles(cell.column),
        width: getColumnWidth(cell.column.id),
        height: rowHeight,
      }}
      onMouseDown={(e) => {
        // Only process left clicks (button 0), ignore right clicks
        if (e.button !== 0) return
        handleClickRef.current = null

        const target = e.target as HTMLElement

        // check we are not clicking on expander (the row's button: a task card's status label
        // carries the same class)
        if (target.closest('button.expander')) return

        // check we are not clicking in a dropdown, or in anything the cell opened in a portal
        // (e.g. a dropdown's search box), which would lose its focus to the cell
        if (target.closest('.options') || !e.currentTarget.contains(target)) return

        e.currentTarget.focus()

        // Handle double-click via e.detail (browser's native click count).
        // We handle it here in mousedown instead of relying on the dblclick event,
        // because the 1st mousedown triggers React state updates that can replace
        // the DOM node, preventing the native dblclick event from firing.
        if (e.detail === 2) {
          // comments cells are read-only but their double-click opens the details panel, so don't block them here
          const isReadOnly = isTargetReadOnly(e) && cell.column.id !== 'comments'
          if (
            isReadOnly ||
            isEntityRestricted(cell.row.original.primary.entityType) ||
            isGroup ||
            cell.row.original.readOnly
          ) {
            e.preventDefault()
            return
          }

          // name column: select row to open details panel
          // comments column: same — comments are read and written in the details panel feed
          if (['name', 'comments'].includes(cell.column.id) && !target.closest('button.expander')) {
            // all ProjectTreeTable pages render their details panel under the 'overview' scope
            if (cell.column.id === 'comments') setDetailsPanelTabForScope('overview', 'feed')
            const rowSelectionCellId = getCellId(cell.row.id, ROW_SELECTION_COLUMN_ID)
            const additive = e.metaKey || e.ctrlKey
            const position = parseCellId(rowSelectionCellId)

            setSelectedCells((prev) => {
              const newSelection = additive ? new Set(prev) : new Set<CellId>()
              newSelection.add(rowSelectionCellId)
              newSelection.add(cellId)
              return newSelection
            })
            if (position) {
              setAnchorCell(position)
              setFocusedCellId(rowSelectionCellId)
            }
          }
          // thumbnail: open viewer
          else if (cell.column.id === 'thumbnail') {
            if (onOpenPlayer) {
              const entity = getEntityById(cell.row.original.primary.id)
              if (entity) {
                const targetIds = getEntityViewierIds(entity)
                // open the scrubbed reviewable at the hovered filmstrip frame
                const filmstrip = getFilmstripTarget(e)
                onOpenPlayer(targetIds, {
                  quickView: true,
                  goToPosition: filmstrip?.position,
                  reviewableId: filmstrip?.fileId,
                })
              }
            }
          }
          // other cells: start editing
          else if (!rowReadOnly) {
            setEditingCellId(cellId)
          }

          e.preventDefault()
          return
        }

        // only name column can be selected for group rows
        if (isGroup && cell.column.id !== 'name') return clearSelection()

        // check if this is a restricted entity - prevent editing
        const isRestricted =
          isGroup || isEntityRestricted(cell.row.original.primary.entityType) || rowReadOnly

        // if clicking on an edit trigger, start editing
        if (target.closest('.' + EDIT_TRIGGER_CLASS) && !isRestricted) {
          // Select the cell first if not already selected
          if (!isCellSelected(cellId)) {
            selectCell(cellId, false, false)
            focusCell(cellId)
          }
          setEditingCellId(cellId)
          return
        }

        // a drag handle (the entity icon of the name) drags the selected rows, so pressing it in
        // a selected cell keeps the selection until mouseup, and the default is kept to start the drag
        const isDragHandle = !!target.closest('[draggable="true"]')
        if (isDragHandle && isCellSelected(cellId)) {
          handleClickRef.current = { additive: e.metaKey || e.ctrlKey, range: e.shiftKey }
          return
        }

        // a press on a picker of a selected task card keeps the selection: the edit goes to the
        // tasks of every selected task cell
        if (
          isTaskColumnId(cell.column.id) &&
          target.closest('.tag.editable') &&
          isCellSelected(cellId) &&
          !e.shiftKey &&
          !e.metaKey &&
          !e.ctrlKey
        ) {
          return
        }

        // If there's an active edit on a different cell, blur it first to save changes
        if (editingCellId && editingCellId !== cellId) {
          // Find the currently editing input and blur it
          const editingInput = document.querySelector(
            `#${editingCellId} input, #${editingCellId} [role="textbox"]`,
          ) as HTMLElement
          if (editingInput) {
            editingInput.blur()
            // Wait a tick for the blur event to process and save
            setTimeout(() => {
              proceedWithSelection()
            }, 0)
            return
          }
        }

        proceedWithSelection()

        function proceedWithSelection() {
          const additive = e.metaKey || e.ctrlKey || isRowSelectionColumn
          if (e.shiftKey) {
            // Shift+click extends selection from anchor cell
            selectCell(cellId, additive, true) // true for range selection
          } else {
            startSelection(cellId, additive)
          }

          // Prevent default browser behavior to ensure focus stays on the cell
          if (!isDragHandle) e.preventDefault()
        }
      }}
      onMouseOver={(e) => {
        if (e.buttons === 1) {
          // check not selecting am edit trigger
          const target = e.target as HTMLElement
          if (target.closest('.' + EDIT_TRIGGER_CLASS)) return

          // Left button is pressed during mouse move - drag selection
          // Note: extendSelection is always called to allow drag to continue through cells
          // Restricted cells will be filtered out later
          extendSelection(cellId, isRowSelectionColumn)
        }
      }}
      onMouseUp={() => {
        // a click on the drag handle that did not drag
        const handleClick = handleClickRef.current
        handleClickRef.current = null
        if (handleClick?.range) selectCell(cellId, handleClick.additive, true)
        else if (handleClick) startSelection(cellId, handleClick.additive)
        endSelection(cellId)
      }}
      onDragStartCapture={() => {
        handleClickRef.current = null
      }}
      onDoubleClick={(e) => {
        // Double-click is primarily handled in onMouseDown via e.detail === 2.
        // Prevent default to avoid text selection on double-click.
        e.preventDefault()
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        // if the cell is not selected, select it and deselect all others
        if (!isCellSelected(cellId)) {
          selectCell(cellId, false, false)
        }
      }}
      onKeyDown={() => {
        // keyboard events are handled in useKeyboardNavigation hook
      }}
    >
      <TableCellContext.Provider value={cellContext}>
        {flexRender(cell.column.columnDef.cell, cell.getContext())}
      </TableCellContext.Provider>
      {columnConfig?.groupEdge && <Styled.GroupEdge className={columnConfig.groupEdge} />}
    </Styled.TD>
  )
}
