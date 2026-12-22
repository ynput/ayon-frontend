import { isTaskColumnId } from '../taskColumns/taskColumnsHelpers'
import { ContextMenuItemType, useCreateContextMenu } from '../../ContextMenu/useCreateContextMenu'
import useDeleteEntities from './useDeleteEntities'
import { getPlatformShortcutKey, KeyMode } from '../../../util/platform'
import { ENTITY_COLUMN_IDS } from '../utils/columnIds'
import { getCellId, parseCellId } from '../utils/cellUtils'
import { useClipboard } from '../context/clipboard-context'
import { useSelectionCellsContext } from '../context/selection-cells'
import { useProjectTableContext } from '../context/project-table'
import { ROW_SELECTION_COLUMN_ID } from '../constants'
import { useProjectDataContext } from '../context/project-data'
import { useCellEditing } from '../context/cell-editing'
import { InheritFromParentEntity } from './useUpdateTableData'
import { ProjectTableAttribute, TableRow } from '../types'
import { UseHistoryReturn } from './useHistory'
import { GROUP_BY_ID } from './useBuildGroupByTableData'
import { ColumnDef } from '@tanstack/react-table'
import {
  EntityMap,
  getCompareViewerIds,
  getEntityViewierIds,
  isProductWithoutVersion,
} from '../utils'
import { isEntityRestricted } from '../utils/restrictedEntity'
import { CSV_DELIMITERS } from '../../TableExport/csvFile'
import { useMemo } from 'react'
import { useProjectContext, useTableExportContext } from '@shared/context'
import { useCanCompareInViewer } from '@shared/hooks'
import { useHierarchySelection } from '@shared/containers/Slicer/hooks/useHierarchySelection'
import {
  newEntityDefinitions,
  type NewEntityType,
} from '@shared/containers/NewEntity/util/entityDefinitions'
import type { NewEntityOpenConfig } from '@shared/containers/NewEntity/context/new-entity'
import { MENU_DIVIDER } from '@shared/components/Menu/menuSections'

type ContextEvent = React.MouseEvent<HTMLTableSectionElement, MouseEvent>

export type HeaderLabel = { id: string; label: string }

export type TableCellContextData = {
  cellId: string
  columnId: string
  entityId: string
  entityType: 'folder' | 'task' | 'product' | 'version' | 'unknown' | undefined
  parentId?: string
  attribField: ProjectTableAttribute | undefined // the attribute field if any (fps, custom attribs, etc.)
  column: {
    id: string
    label: string
  }
  isGroup: boolean // if the cell is a group header
  data?: EntityMap | undefined
}
type DefaultMenuItem =
  | 'copy-paste'
  | 'show-details'
  | 'rename'
  | 'expand-collapse'
  | 'inherit'
  | 'delete'
  | 'export'
  | 'create-folder'
  | 'create-task'
  | 'open-viewer'
  | 'separator' // a line between sections; the menu drops it when a section has nothing to show
export type ContextMenuItemConstructor = (
  e: ContextEvent,
  cell: TableCellContextData,
  selectedCells: TableCellContextData[],
  meta: {
    selectedCells: string[] // minus row selection cells
    scopedCells: string[] // the menu's whole selection, incl. the checkbox cells when opened from one
    selectedRows: string[]
    selectedColumns: string[]
    selectedFullRows: string[] // if the full row is selected
    selectedGroups: string[] // groups if any
  },
  context: {
    history: UseHistoryReturn
  },
) => ContextMenuItemType | ContextMenuItemType[] | undefined
export type ContextMenuItemConstructors = (DefaultMenuItem | ContextMenuItemConstructor)[]

type CellContextMenuProps = {
  attribs: ProjectTableAttribute[]
  columns?: ColumnDef<TableRow>[]
  headerLabels: HeaderLabel[]
  onOpenNew?: (type: 'folder' | 'task', config?: NewEntityOpenConfig) => void
  contextMenuItems?: ContextMenuItemConstructors
}

const useCellContextMenu = ({
  attribs,
  headerLabels = [],
  onOpenNew,
  contextMenuItems: propsContextMenuItems,
}: CellContextMenuProps) => {
  const { projectName } = useProjectContext()
  // context hooks
  const {
    showHierarchy,
    getEntityById,
    toggleExpandAll,
    toggleExpands,
    expanded,
    contextMenuItems: contextContextMenuItems = [],
    powerpack,
    onOpenFolder,
    onOpenPlayer,
    isRowReadOnly,
  } = useProjectTableContext()
  const canCompare = useCanCompareInViewer()

  // Merge context menu items from props and context
  const contextMenuItems = useMemo(
    () => [...contextContextMenuItems, ...(propsContextMenuItems || [])],
    [contextContextMenuItems, propsContextMenuItems],
  )
  const slicerSelection = useHierarchySelection()
  const hasSlicerFolder = Object.values(slicerSelection || {}).some(Boolean)
  const { canWriteLabelPermission, canWriteNamePermission } = useProjectDataContext()
  const { copyToClipboard, exportCSV, pasteFromClipboard } = useClipboard()
  const { selectedCells, setSelectedCells, clearSelection, selectCell, focusCell } =
    useSelectionCellsContext()
  const { inheritFromParent, history, setEditingCellId } = useCellEditing()

  // update entity context

  // data mutations
  const deleteEntities = useDeleteEntities({})

  const [cellContextMenuShow] = useCreateContextMenu([], powerpack)

  // Helper function to identify attributes that can be inherited
  const getEntitiesToInherit = (selected: string[]): InheritFromParentEntity[] => {
    return selected.reduce((acc, cellId) => {
      const { rowId, colId } = parseCellId(cellId) || {}
      if (!rowId || !colId || !colId.startsWith('attrib_')) return acc

      const entity = getEntityById(rowId)
      if (!entity) return acc
      const entityId = entity.entityId || entity.id

      const attribName = colId.replace('attrib_', '')
      //   get attrib model
      const attribModel = attribs.find((attrib) => attrib.name === attribName)
      // is the attrib inheritable?
      const isInheritable = attribModel?.data.inherit

      // Check if this attribute is owned by the entity (not inherited)
      if (entity.ownAttrib?.includes(attribName) && isInheritable) {
        // Find existing entry or create new one
        const existingIndex = acc.findIndex((item) => item.entityId === entityId)

        if (existingIndex >= 0) {
          // Add to existing entity's attribs if not already there
          if (!acc[existingIndex].attribs.includes(attribName)) {
            acc[existingIndex].attribs.push(attribName)
          }
        } else {
          // Create new entity entry
          acc.push({
            rowId: entityId,
            entityId: entityId,
            entityType: 'folderId' in entity ? 'task' : 'folder',
            attribs: [attribName],
            ownAttrib: entity.ownAttrib || [],
            // @ts-ignore
            folderId: entity.parentId ?? entity.folderId,
          })
        }
      }

      return acc
    }, [] as InheritFromParentEntity[])
  }

  const copyAndPasteItems: ContextMenuItemConstructor = (e, cell, selected, meta) => {
    return [
      {
        label: 'Copy',
        icon: 'content_copy',
        shortcut: getPlatformShortcutKey('c', [KeyMode.Ctrl]),
        command: () => copyToClipboard(meta.selectedCells),
        hidden: cell.isGroup || cell.columnId === 'thumbnail',
      },
      {
        label: `Copy row${meta.selectedFullRows.length > 1 ? 's' : ''}`,
        icon: 'content_copy',
        command: () => copyToClipboard(meta.selectedFullRows, true),
        hidden:
          cell.columnId !== 'name' ||
          !meta.selectedFullRows.some(
            (cellId) => parseCellId(cellId)?.rowId === parseCellId(cell.cellId)?.rowId,
          ),
      },
      {
        label: 'Paste',
        icon: 'content_paste',
        shortcut: getPlatformShortcutKey('v', [KeyMode.Ctrl]),
        command: () => pasteFromClipboard(meta.selectedCells),
        hidden:
          cell.columnId === 'name' ||
          cell.columnId === 'thumbnail' ||
          cell.isGroup ||
          isRowReadOnly(parseCellId(cell.cellId)?.rowId ?? ''),
        disabled: cell.attribField?.readOnly,
      },
    ]
  }

  const showDetailsItem: ContextMenuItemConstructor = (e, cell, selected, meta) => ({
    label: 'Show details',
    icon: 'dock_to_left',
    shortcut:
      onOpenFolder && cell.columnId === ENTITY_COLUMN_IDS.folder ? undefined : 'Double click',
    command: () => {
      const rowSelectionCellId = getCellId(cell.entityId, ROW_SELECTION_COLUMN_ID)
      // select the row to open the details
      selectCell(rowSelectionCellId, false, false)
    },
    hidden:
      cell.columnId !== 'name' ||
      meta.selectedRows.length > 1 ||
      cell.isGroup ||
      isEntityRestricted(cell.entityType),
    disabled: isProductWithoutVersion(cell.data),
  })

  const openViewerItem: ContextMenuItemConstructor = (_e, cell, _selected, meta) => {
    const hidden =
      (cell.columnId !== 'thumbnail' && cell.columnId !== 'name') ||
      cell.isGroup ||
      cell.entityType === 'unknown' ||
      isProductWithoutVersion(cell.data)

    const compareIds = getCompareViewerIds(
      meta.selectedRows.flatMap((id) => getEntityById(id) ?? []),
    )
    return [
      {
        label: 'Open in viewer',
        icon: 'play_circle',
        shortcut: 'Spacebar',
        command: () => {
          if (onOpenPlayer) {
            const entity = getEntityById(cell.entityId)
            if (entity) {
              const targetIds = getEntityViewierIds(entity)
              onOpenPlayer(targetIds, { quickView: true })
            }
          }
        },
        hidden,
      },
      {
        label: 'Compare in viewer',
        icon: 'compare',
        shortcut: 'C',
        command: () => compareIds && onOpenPlayer?.(compareIds),
        hidden: hidden || !canCompare || !compareIds || !onOpenPlayer,
      },
    ]
  }

  const expandCollapseChildrenItems: ContextMenuItemConstructor = (e, cell, selected, meta) => [
    {
      label: 'Expand children',
      icon: 'expand_all',
      shortcut: getPlatformShortcutKey('click', [KeyMode.Alt]),
      command: () => toggleExpandAll(meta.selectedRows, true),
      hidden: cell.columnId !== 'name' || cell.entityType !== 'folder',
    },
    {
      label: 'Collapse children',
      icon: 'collapse_all',
      shortcut: getPlatformShortcutKey('click', [KeyMode.Alt]),
      command: () => toggleExpandAll(meta.selectedRows, false),
      hidden: cell.columnId !== 'name' || cell.entityType !== 'folder',
    },
    {
      label: 'Expand',
      icon: 'expand_all',
      command: () => toggleExpands(meta.selectedRows, true),
      hidden:
        cell.columnId !== 'name' ||
        !cell.isGroup ||
        expanded[cell.entityId as keyof typeof expanded],
    },
    {
      label: 'Collapse',
      icon: 'collapse_all',
      command: () => toggleExpands(meta.selectedRows, false),
      hidden:
        cell.columnId !== 'name' ||
        !cell.isGroup ||
        !expanded[cell.entityId as keyof typeof expanded],
    },
  ]

  const deleteItem: ContextMenuItemConstructor = (e, cell, selected, meta) => ({
    label: 'Delete',
    icon: 'delete',
    danger: true,
    // prefer the cell selection; fall back to checkbox/row selection only when no body
    // cells are selected, so row-selected rows still delete on their own but don't get
    // swept in alongside an unrelated cell selection
    command: () => {
      const cellRows = [
        ...new Set(
          meta.selectedCells
            .map((cellId) => parseCellId(cellId))
            // a task column's cell is the folder's tasks, not the folder
            .filter((cell) => !!cell && !isTaskColumnId(cell.colId))
            .map((cell) => cell?.rowId)
            .filter((rowId): rowId is string => !!rowId),
        ),
      ]
      deleteEntities(cellRows.length ? cellRows : meta.selectedRows)
    },
    hidden: cell.columnId !== 'name' || cell.isGroup,
  })

  const inheritItem: ContextMenuItemConstructor = (e, cell, selected, meta) => {
    const entitiesToInherit = getEntitiesToInherit(meta.selectedCells)
    const canInheritFromParent =
      entitiesToInherit.length > 0 &&
      !(meta.selectedRows.length > 1 && meta.selectedColumns.length > 1)

    return {
      label: 'Inherit from parent',
      icon: 'disabled_by_default',
      command: () => inheritFromParent(entitiesToInherit),
      hidden: !canInheritFromParent,
    }
  }

  const tableExport = useTableExportContext()
  // the Power Pack export when the table registered what it exports, else the cells as shown
  const exportItem: ContextMenuItemConstructor = (e, cell, _selected, meta) =>
    tableExport?.isAvailable && tableExport.source
      ? {
          label: 'Export',
          icon: 'download',
          command: () => {
            // the export reads the table selection: narrow it to the cells the menu acted on
            setSelectedCells(new Set(meta.scopedCells))
            tableExport.openExport('selection')
          },
          hidden: cell.isGroup,
        }
      : {
          label: 'Export selection',
          icon: 'download',
          items: CSV_DELIMITERS.map(({ value, label }) => ({
            label: `${label} separated (${value === '\t' ? '.tsv' : '.csv'})`,
            command: () => exportCSV(meta.scopedCells, projectName, value),
          })),
          hidden: cell.isGroup,
        }

  // null lets the dialog run its own fallback chain
  const getSelectedParentFolderIds = (
    cell: TableCellContextData,
    selectedRows: string[],
  ): string[] | null => {
    const rows = selectedRows.length ? selectedRows : [cell.entityId]
    const parents = rows.flatMap((rowId) => {
      const entity = getEntityById(rowId) as (EntityMap & Record<string, any>) | undefined
      if (!entity) return []

      if (entity.entityType === 'folder' || !('folderId' in entity)) return [entity.id]
      return entity.folderId ? [entity.folderId] : []
    })
    return parents.length ? parents : null
  }

  const openNewWithParents = (
    type: NewEntityType,
    cell: TableCellContextData,
    selectedRows: string[],
  ) => {
    const parents = getSelectedParentFolderIds(cell, selectedRows)
    onOpenNew?.(type, parents ? { parentFolderIds: parents } : undefined)
  }

  const createFolderItems: ContextMenuItemConstructor = (e, cell, selected, meta) => [
    {
      label: newEntityDefinitions.folder.createLabel,
      icon: newEntityDefinitions.folder.icon,
      command: () => {
        if (showHierarchy) {
          openNewWithParents('folder', cell, meta.selectedRows)
        } else {
          // grouping modes: let the dialog resolve parents from the slicer
          onOpenNew?.('folder')
        }
      },
      hidden: cell.columnId !== 'name' || !onOpenNew,
    },
    {
      label: `Create root ${newEntityDefinitions.folder.label.toLowerCase()}`,
      icon: newEntityDefinitions.folder.icon,
      command: () => {
        clearSelection()
        onOpenNew?.('folder', { parentFolderIds: [] })
      },
      hidden: cell.columnId !== 'name' || !onOpenNew,
    },
  ]

  const createTaskItem: ContextMenuItemConstructor = (e, cell, selected, meta) => {
    const hasParent = !!getSelectedParentFolderIds(cell, meta.selectedRows) || hasSlicerFolder
    return {
      label: newEntityDefinitions.task.createLabel,
      icon: newEntityDefinitions.task.icon,
      command: () => openNewWithParents('task', cell, meta.selectedRows),
      hidden: cell.columnId !== 'name' || !onOpenNew,
      disabled: !hasParent,
    }
  }

  const renameItem: ContextMenuItemConstructor = (e, cell) => ({
    label: 'Rename',
    icon: 'titlecase',
    shortcut: 'R',
    command: () => {
      const nameCellId = getCellId(cell.entityId, 'name')
      setEditingCellId(nameCellId)
    },
    hidden:
      cell.columnId !== 'name' ||
      cell.isGroup ||
      (cell.entityType !== 'folder' && cell.entityType !== 'task'),
    disabled: !(canWriteNamePermission || canWriteLabelPermission),
  })

  const builtInMenuItems: Record<DefaultMenuItem, ContextMenuItemConstructor> = {
    ['copy-paste']: copyAndPasteItems,
    ['show-details']: showDetailsItem,
    ['rename']: renameItem,
    ['expand-collapse']: expandCollapseChildrenItems,
    ['delete']: deleteItem,
    ['inherit']: inheritItem,
    ['export']: exportItem,
    ['create-folder']: createFolderItems,
    ['create-task']: createTaskItem,
    ['open-viewer']: openViewerItem,
    ['separator']: () => MENU_DIVIDER,
  }

  const getCellData = (cellId: string): TableCellContextData | undefined => {
    const { rowId, colId } = parseCellId(cellId) || {}
    if (!rowId || !colId) return undefined
    const cellEntityData = getEntityById(rowId)
    const attribField = attribs.find((attrib) => attrib.name === colId?.replace('attrib_', ''))
    const column = headerLabels.find((header) => header.id === colId)
    const parentId = cellEntityData
      ? 'parentId' in cellEntityData
        ? cellEntityData.parentId
        : 'folderId' in cellEntityData
        ? cellEntityData.folderId
        : undefined
      : undefined
    return {
      cellId: cellId,
      columnId: colId,
      entityId: cellEntityData?.entityId || cellEntityData?.id || rowId,
      entityType: cellEntityData?.entityType,
      parentId: parentId,
      attribField: attribField,
      isGroup: rowId.startsWith(GROUP_BY_ID),
      column: {
        id: colId,
        label: column?.label || '',
      },
      data: cellEntityData,
    }
  }

  const handleTableBodyContextMenu = (e: ContextEvent) => {
    const target = e.target as HTMLElement
    const tdEl = target.closest('td')
    // the cell is the td's first child with an id (a highlight tint comes before it)
    const cellId = tdEl?.querySelector(':scope > [id]')?.id

    if (!cellId) return

    const cellData = getCellData(cellId)

    if (!cellData) return

    // The menu acts on the selected body cells only: checkbox (row selection) cells are ignored,
    // so a row that is both ticked and cell selected is not counted twice.
    const isRowSelectionCell = parseCellId(cellId)?.colId === ROW_SELECTION_COLUMN_ID
    let currentSelectedCells = Array.from(selectedCells)
    if (!isRowSelectionCell) {
      currentSelectedCells = currentSelectedCells.filter(
        (id) => parseCellId(id)?.colId !== ROW_SELECTION_COLUMN_ID,
      )
    }
    // right clicking outside of the selection selects that cell on its own
    if (!currentSelectedCells.includes(cellId)) {
      currentSelectedCells = [cellId]
      selectCell(cellId, false, false)
      focusCell(cellId)
    }
    // selected cells without row selection cells
    const selectedRealCells = currentSelectedCells.filter(
      (id) => parseCellId(id)?.colId !== ROW_SELECTION_COLUMN_ID,
    )

    const selectedCellsData = currentSelectedCells.flatMap((cellId) => getCellData(cellId) || [])

    // Remove duplicates based on entityId - prioritize full row selection over individual cells
    const filteredSelectedCellsData = [
      ...new Map(selectedCellsData.map((e) => [e.entityId, e])).values(),
    ]

    const selectedCellRows: string[] = []
    const selectedCellColumns: string[] = []
    const selectedCellFullRows: string[] = []
    const selectedCellsGroups: string[] = [] // find cells that are group headers
    for (const { entityId, columnId } of filteredSelectedCellsData) {
      if (entityId && !selectedCellRows.includes(entityId)) selectedCellRows.push(entityId)
      if (columnId && !selectedCellColumns.includes(columnId)) selectedCellColumns.push(columnId)
      if (columnId === ROW_SELECTION_COLUMN_ID && !selectedCellFullRows.includes(entityId))
        selectedCellFullRows.push(entityId)
      if (entityId.startsWith(GROUP_BY_ID)) selectedCellsGroups.push(entityId)
    }

    const constructedMenuItems = contextMenuItems.flatMap((constructor) =>
      typeof constructor === 'function'
        ? constructor(
            e,
            cellData,
            filteredSelectedCellsData,
            {
              selectedCells: selectedRealCells, // selected cells without row selection
              scopedCells: currentSelectedCells,
              selectedRows: selectedCellRows,
              selectedColumns: selectedCellColumns,
              selectedFullRows: selectedCellFullRows,
              selectedGroups: selectedCellsGroups, // groups if any
            },
            {
              history,
            },
          )
        : builtInMenuItems[constructor]?.(
            e,
            cellData,
            filteredSelectedCellsData,
            {
              selectedCells: selectedRealCells, // selected cells without row selection
              scopedCells: currentSelectedCells,
              selectedRows: selectedCellRows,
              selectedColumns: selectedCellColumns,
              selectedFullRows: selectedCellFullRows,
              selectedGroups: selectedCellsGroups, // groups if any
            },
            { history },
          ),
    )

    cellContextMenuShow(e, constructedMenuItems)
  }

  return { handleTableBodyContextMenu }
}

export default useCellContextMenu
