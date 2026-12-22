import { useCallback } from 'react'
import {
  ContextMenuItemType,
  useCreateContextMenu,
  getCellId,
  parseCellId,
  ROW_SELECTION_COLUMN_ID,
  useSelectionCellsContext,
} from '@shared/containers'
import { VPContextMenuItems } from './useVPContextMenu'
import { useVersionsDataContext } from '../context/vp-data'

const GRID_COLUMN_ID = 'name'

export const useVPGridContextMenu = (contextMenuItems: VPContextMenuItems) => {
  const { selectedCells, setSelectedCells, setFocusedCellId } = useSelectionCellsContext()
  const {
    showDetailsItem,
    openViewerItem,
    compareViewerItem,
    openInOverviewItem,
    uploadVersionItem,
    addToListItem,
    productDetailItem,
    versionDetailItem,
    deleteVersionItem,
    deleteProductItem,
  } = contextMenuItems
  const { entitiesMap } = useVersionsDataContext()
  const [ctxMenuShow] = useCreateContextMenu([])

  // Get all selected entity IDs from the selectedCells set
  const getSelectedEntityIds = useCallback((): string[] => {
    const entityIds = new Set<string>()
    Array.from(selectedCells).forEach((cellId) => {
      const parsed = parseCellId(cellId)
      // checkbox (row selection) cells are ignored, only the selected cards count
      if (parsed?.rowId && parsed.colId !== ROW_SELECTION_COLUMN_ID) {
        entityIds.add(parsed.rowId)
      }
    })
    return Array.from(entityIds)
  }, [selectedCells])

  const handleGridContextMenu = useCallback(
    (e: React.MouseEvent, entityId: string) => {
      e.preventDefault()
      e.stopPropagation()

      const selectedEntityIds = getSelectedEntityIds()

      const isSelected = selectedEntityIds.includes(entityId)
      const targetEntityIds = isSelected ? selectedEntityIds : [entityId]

      // Get entity for cell context
      const entity = entitiesMap.get(entityId)
      if (!entity) return

      // Create mock cell and meta objects for ContextMenuItemConstructor
      const mockCell = {
        cellId: getCellId(entityId, GRID_COLUMN_ID),
        columnId: GRID_COLUMN_ID,
        entityId: entity.id,
        entityType: entity.entityType,
        parentId: undefined,
        attribField: undefined,
        column: {
          id: GRID_COLUMN_ID,
          label: 'Name',
        },
        isGroup: false,
        data: entity,
      }

      const mockMeta = {
        selectedCells: targetEntityIds.map((id) => getCellId(id, GRID_COLUMN_ID)),
        scopedCells: targetEntityIds.map((id) => getCellId(id, GRID_COLUMN_ID)),
        selectedRows: targetEntityIds,
        selectedColumns: [GRID_COLUMN_ID],
        selectedFullRows: [],
        selectedGroups: [],
      }

      const mockContext = {
        history: {} as any, // Mock history object - not used by our menu items
      }

      // Build menu items using ContextMenuItemConstructor functions
      const menuItems: ContextMenuItemType[] = []

      const showDetailsMenuItem = showDetailsItem(
        e as any,
        mockCell as any,
        [],
        mockMeta,
        mockContext,
      )
      if (showDetailsMenuItem && !Array.isArray(showDetailsMenuItem)) {
        const nameCellId = getCellId(entityId, GRID_COLUMN_ID)
        const showTargetDetails = () => {
          setSelectedCells(new Set([nameCellId, getCellId(entityId, ROW_SELECTION_COLUMN_ID)]))
          setFocusedCellId(nameCellId)
        }
        menuItems.push(
          isSelected ? showDetailsMenuItem : { ...showDetailsMenuItem, command: showTargetDetails },
        )
      }

      const openViewerMenuItem = openViewerItem(
        e as any,
        mockCell as any,
        [],
        mockMeta,
        mockContext,
      )
      if (openViewerMenuItem) {
        menuItems.push(openViewerMenuItem)
      }

      const compareViewerMenuItem = compareViewerItem(
        e as any,
        mockCell as any,
        [],
        mockMeta,
        mockContext,
      )
      if (compareViewerMenuItem) {
        menuItems.push(compareViewerMenuItem)
      }

      const openInOverviewMenuItem = openInOverviewItem(
        e as any,
        mockCell as any,
        [],
        mockMeta,
        mockContext,
      )
      if (openInOverviewMenuItem && !Array.isArray(openInOverviewMenuItem)) {
        menuItems.push(openInOverviewMenuItem)
      }

      const uploadVersionMenuItem = uploadVersionItem(
        e as any,
        mockCell as any,
        [],
        mockMeta,
        mockContext,
      )
      if (uploadVersionMenuItem) {
        menuItems.push(uploadVersionMenuItem)
      }

      const addToListMenuItem = addToListItem(e as any, mockCell as any, [], mockMeta, mockContext)
      if (addToListMenuItem) {
        if (Array.isArray(addToListMenuItem)) {
          menuItems.push(...addToListMenuItem)
        } else {
          menuItems.push(addToListMenuItem)
        }
      }

      const productDetailMenuItem = productDetailItem(
        e as any,
        mockCell as any,
        [],
        mockMeta,
        mockContext,
      )
      if (productDetailMenuItem) {
        menuItems.push(productDetailMenuItem)
      }

      const versionDetailMenuItem = versionDetailItem(
        e as any,
        mockCell as any,
        [],
        mockMeta,
        mockContext,
      )
      if (versionDetailMenuItem) {
        menuItems.push(versionDetailMenuItem)
      }

      const deleteVersionMenuItem = deleteVersionItem(
        e as any,
        mockCell as any,
        [],
        mockMeta,
        mockContext,
      )
      if (deleteVersionMenuItem) {
        menuItems.push(deleteVersionMenuItem)
      }

      const deleteProductMenuItem = deleteProductItem(
        e as any,
        mockCell as any,
        [],
        mockMeta,
        mockContext,
      )
      if (deleteProductMenuItem) {
        menuItems.push(deleteProductMenuItem)
      }

      ctxMenuShow(e, menuItems)
    },
    [
      ctxMenuShow,
      showDetailsItem,
      addToListItem,
      openViewerItem,
      compareViewerItem,
      openInOverviewItem,
      uploadVersionItem,
      productDetailItem,
      versionDetailItem,
      deleteVersionItem,
      deleteProductItem,
      getSelectedEntityIds,
      setSelectedCells,
      setFocusedCellId,
      entitiesMap,
    ],
  )

  return { handleGridContextMenu }
}
