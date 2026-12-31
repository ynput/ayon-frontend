import { useCallback } from 'react'
import {
  ContextMenuItemConstructor,
  getCellId,
  parseCellId,
  parseRowId,
  ROW_SELECTION_COLUMN_ID,
  useSelectionCellsContext,
  useProjectTableContext,
  getEntityViewierIds,
  isProductWithoutVersion,
  useAddonEntityMenuItems,
  useEntityActionsMenuItems,
} from '@shared/containers'
import { useProjectTableState } from '@shared/containers/ProjectTreeTable'
import { useVersionsDataContext } from '../context/vp-data'
import { useEntityListsContext } from '@pages/ProjectListsPage/context'
import { useVersionUploadContext } from '@shared/components'
import { versionNodeToEditorVersionNode } from '../util'
import { useProjectContext, useDeleteEntitiesContext, type DeletableEntity } from '@shared/context'
import { useLazyGetProductVersionsQuery } from '@shared/api'
import useOpenListItemFolder from '@pages/ProjectListsPage/hooks/useOpenListItemFolder'

// prefer the cell selection; fall back to checkbox/row selection only when no body cells
// are selected, then the clicked cell — so a stray row-selection isn't swept in alongside
// an unrelated cell selection
const resolveSelectedEntityIds = (meta: any, cell: any): string[] => {
  const cellEntityIds = [
    ...new Set(
      ((meta.selectedCells as string[]) || [])
        .map((cellId) => {
          const rowId = parseCellId(cellId)?.rowId
          return rowId ? parseRowId(rowId) : undefined
        })
        .filter((id): id is string => !!id),
    ),
  ]
  if (cellEntityIds.length) return cellEntityIds
  if (meta.selectedRows?.length) return meta.selectedRows
  return [cell.entityId]
}

export interface VPContextMenuItems {
  showDetailsItem: ContextMenuItemConstructor
  openViewerItem: ContextMenuItemConstructor
  openInOverviewItem: ContextMenuItemConstructor
  actionsItem: ContextMenuItemConstructor
  uploadVersionItem: ContextMenuItemConstructor
  addToListItem: ContextMenuItemConstructor
  productDetailItem: ContextMenuItemConstructor
  versionDetailItem: ContextMenuItemConstructor
  deleteVersionItem: ContextMenuItemConstructor
  deleteProductItem: ContextMenuItemConstructor
  // items addons contribute (entityMenuItem slot)
  addonTopItems: ContextMenuItemConstructor
  addonItems: ContextMenuItemConstructor
}

export const useVPContextMenu = (callbacks?: {
  onOpenProductDetail?: (productIds: string[]) => void
  onOpenVersionDetail?: (versionIds: string[]) => void
}): VPContextMenuItems => {
  const { selectedCells, setSelectedCells, selectCell } = useSelectionCellsContext()
  const { entitiesMap } = useVersionsDataContext()
  const { buildAddToListItem } = useEntityListsContext()
  const { onOpenPlayer } = useProjectTableContext()
  const { projectName } = useProjectContext()
  const { deleteEntities } = useDeleteEntitiesContext()
  const { onOpenVersionUpload } = useVersionUploadContext()
  const { getFolderLink } = useOpenListItemFolder()

  const [getProductVersions] = useLazyGetProductVersionsQuery()

  // once the versions are gone, offer to delete their products that have no version left.
  // Asked from the server: the page can show only some of a product's versions
  const offerEmptyProductsDelete = useCallback(
    async (products: Map<string, { name: string; folder?: string }>) => {
      const emptyProducts = await Promise.all(
        [...products].map(async ([id, { name, folder }]) => {
          try {
            const res = await getProductVersions({ projectName, productId: id }).unwrap()
            const product = res.project.product
            return product && product.versionList.length === 0 ? { id, name, folder } : null
          } catch {
            return null
          }
        }),
      )
      const empty = emptyProducts.filter((p) => !!p)
      if (empty.length === 0) return

      // product names repeat across folders: name the folder too
      const names = empty
        .map((p) => (p.folder ? `"${p.name}" in "${p.folder}"` : `"${p.name}"`))
        .join(', ')
      const message =
        empty.length === 1
          ? `Product ${names} has no versions left. Do you want to delete the product too? This action cannot be undone.`
          : `Products ${names} have no versions left. Do you want to delete these products too? This action cannot be undone.`
      const entities = empty.map(
        ({ id, name }): DeletableEntity => ({ id, name, entityType: 'product', projectName }),
      )
      deleteEntities(entities, { message })
    },
    [deleteEntities, getProductVersions, projectName],
  )

  // Shared delete version handler — delegates to the standardized delete flow
  const handleDeleteVersion = useCallback(
    (versionIds: string[], versionNames: string[]) => {
      const entities = versionIds.map(
        (id, i): DeletableEntity => ({
          id,
          entityType: 'version',
          name: versionNames[i],
          projectName,
        }),
      )
      // products of the deleted versions, by id
      const products = new Map<string, { name: string; folder?: string }>()
      for (const id of versionIds) {
        const entity = entitiesMap.get(id)
        if (entity?.entityType === 'version' && entity.product?.id) {
          const folder = entity.product.folder
          products.set(entity.product.id, {
            name: entity.product.name,
            folder: folder?.label || folder?.name,
          })
        }
      }
      deleteEntities(entities, { onSuccess: () => void offerEmptyProductsDelete(products) })
    },
    [deleteEntities, entitiesMap, offerEmptyProductsDelete, projectName],
  )

  // Shared delete product handler — delegates to the standardized delete flow
  const handleDeleteProduct = useCallback(
    (productIds: string[], productNames: string[]) => {
      const entities = productIds.map(
        (id, i): DeletableEntity => ({
          id,
          entityType: 'product',
          name: productNames[i],
          projectName,
        }),
      )
      deleteEntities(entities)
    },
    [deleteEntities, projectName],
  )

  // Show details context menu item
  const showDetailsItem: ContextMenuItemConstructor = useCallback(
    (_e: any, cell: any, _selected: any, meta: any) => ({
      label: 'Show details',
      icon: 'dock_to_left',
      shortcut: 'Double click',
      command: () => {
        // For grid view, we need to add row selection cells for all selected entities
        if (meta.selectedRows.length > 0) {
          const selectedRows = new Set<string>()
          for (const entityId of meta.selectedRows) {
            const rowSelectionCellId = getCellId(entityId, ROW_SELECTION_COLUMN_ID)
            selectedRows.add(rowSelectionCellId)
          }
          // drop other checkbox cells so unrelated rows do not join the details selection
          const bodyCells = [...selectedCells].filter(
            (id) => parseCellId(id)?.colId !== ROW_SELECTION_COLUMN_ID,
          )
          setSelectedCells(new Set<string>([...bodyCells, ...selectedRows]))
        } else {
          // For table view, select the row to open details
          const rowSelectionCellId = getCellId(cell.entityId, ROW_SELECTION_COLUMN_ID)
          selectCell(rowSelectionCellId, false, false)
        }
      },
      hidden: meta.selectedRows.length > 1 || cell.isGroup,
      disabled: isProductWithoutVersion(cell.data),
    }),
    [setSelectedCells, selectCell, selectedCells],
  )

  // Open viewer context menu item
  const openViewerItem: ContextMenuItemConstructor = useCallback(
    (_e: any, cell: any, _selected: any, meta: any) => {
      // Use the first selected row or the cell entity
      const targetEntityId = meta.selectedRows[0] || cell.entityId
      let targetEntity = entitiesMap.get(targetEntityId)

      // If we found a product, check if it has a featured version
      if (targetEntity?.entityType === 'product') {
        const product = targetEntity as any
        if (product.featuredVersion?.id) {
          targetEntity =
            entitiesMap.get(product.featuredVersion.id) ||
            versionNodeToEditorVersionNode(product.featuredVersion)
        } else {
          return undefined
        }
      }

      if (!targetEntity || targetEntity.entityType !== 'version') {
        return undefined
      }

      return {
        label: 'Open in viewer',
        icon: 'play_circle',
        shortcut: 'Spacebar',
        command: () => {
          if (onOpenPlayer && targetEntity) {
            const targetIds = getEntityViewierIds(targetEntity as any)
            onOpenPlayer(targetIds, { quickView: true })
          }
        },
        hidden: cell.isGroup,
      }
    },
    [entitiesMap, onOpenPlayer],
  )

  // the product's or version's shot on the Overview page
  const openInOverviewItem: ContextMenuItemConstructor = useCallback(
    (_e: any, cell: any, _selected: any, meta: any) => {
      if (meta.selectedRows.length > 1 || cell.isGroup) return undefined
      const entity = entitiesMap.get(meta.selectedRows[0] || cell.entityId) as any
      const folderId: string | undefined =
        entity?.entityType === 'product'
          ? entity.folderId
          : entity?.entityType === 'version'
          ? entity.product?.folder?.id
          : undefined
      const link = folderId && getFolderLink(folderId, 'overview')
      if (!link) return undefined
      return {
        label: 'Open in overview',
        icon: 'open_in_new',
        href: link.href,
        command: link.command,
      }
    },
    [entitiesMap, getFolderLink],
  )

  // web actions of the versions; a product stands for its featured version, like in the details panel
  const buildActionsItems = useEntityActionsMenuItems()
  const actionsItem: ContextMenuItemConstructor = useCallback(
    (_e: any, cell: any, _selected: any, meta: any) => {
      if (cell.isGroup) return undefined
      const entities = resolveSelectedEntityIds(meta, cell).map((id) => entitiesMap.get(id) as any)
      const versions = entities.flatMap((entity) => {
        const version = entity?.entityType === 'product' ? entity.featuredVersion : entity
        return version?.id ? [version] : []
      })
      const items = buildActionsItems(
        versions.map(({ id, hasReviewables }) => ({
          id,
          projectName,
          entityType: 'version',
          hasReviewables,
        })),
      )
      const item = items.find(({ id }) => id === 'web-actions')
      // name the version a product's actions run on
      if (item && entities.length === 1 && entities[0].entityType === 'product')
        item.label = `Actions (${versions[0].name})`
      return items
    },
    [entitiesMap, buildActionsItems, projectName],
  )

  // Upload version context menu item
  const uploadVersionItem: ContextMenuItemConstructor = useCallback(
    (_e: any, cell: any, _selected: any, meta: any) => {
      // Get selected entity IDs from meta, or use the cell entity
      const selectedEntityIds = meta.selectedRows.length > 0 ? meta.selectedRows : [cell.entityId]

      // Only allow single selection for upload
      if (selectedEntityIds.length !== 1) {
        return {
          label: 'Upload version',
          icon: 'upload',
          disabled: true,
        }
      }

      const entityId = selectedEntityIds[0]
      const entity = entitiesMap.get(entityId)
      if (!entity) return undefined

      let productId: string | undefined
      let folderId: string | undefined
      let linkedTask:
        | { id: string; name: string; label?: string | null; taskType: string }
        | undefined
      let latestVersionNumber: number | undefined
      let latestVersionId: string | undefined
      if (entity.entityType === 'product') {
        productId = entity.id
        folderId = entity.folderId
        const versions = (entity as any).versions as { id: string; version: number }[] | undefined
        if (versions?.length) {
          const latest = versions.reduce((a, b) => (a.version > b.version ? a : b))
          latestVersionNumber = latest.version
          latestVersionId = latest.id
          // Look up the latest version in entitiesMap to get its task data
          const latestVersion = entitiesMap.get(latest.id)
          linkedTask = (latestVersion as any)?.task
        }
      } else if (entity.entityType === 'version' && 'product' in entity) {
        productId = (entity as any).product?.id
        folderId = (entity as any).product?.folder?.id
        linkedTask = (entity as any).task
      }

      if (!productId) return undefined

      return {
        label: 'Upload version',
        icon: 'upload',
        command: () =>
          onOpenVersionUpload({
            productId,
            folderId,
            taskId: linkedTask?.id,
            linkedTask,
            latestVersionNumber,
            latestVersionId,
          }),
        hidden: cell.isGroup,
      }
    },
    [entitiesMap, onOpenVersionUpload],
  )

  // Product detail context menu item
  const productDetailItem: ContextMenuItemConstructor = useCallback(
    (_e: any, cell: any, _selected: any, meta: any) => {
      // Get selected entity IDs from meta, or use the cell entity
      const selectedEntityIds = meta.selectedRows.length > 0 ? meta.selectedRows : [cell.entityId]

      // Filter to only product entities
      const productIds: string[] = []

      for (const entityId of selectedEntityIds) {
        const entity = entitiesMap.get(entityId)
        if (entity && entity.entityType === 'product') {
          productIds.push(entity.id)
        }
      }

      // If no products selected, don't show the menu item
      if (productIds.length === 0) {
        return undefined
      }

      return {
        label: 'Product data',
        icon: 'database',
        command: () => {
          callbacks?.onOpenProductDetail?.(productIds)
        },
        hidden: cell.isGroup,
      }
    },
    [entitiesMap, callbacks],
  )

  // Version detail context menu item
  const versionDetailItem: ContextMenuItemConstructor = useCallback(
    (_e: any, cell: any, _selected: any, meta: any) => {
      // Get selected entity IDs from meta, or use the cell entity
      const selectedEntityIds = meta.selectedRows.length > 0 ? meta.selectedRows : [cell.entityId]

      // Filter to only version entities
      const versionIds: string[] = []

      for (const entityId of selectedEntityIds) {
        const entity = entitiesMap.get(entityId)
        if (entity && entity.entityType === 'version') {
          versionIds.push(entity.id)
        }
      }

      // If no versions selected, don't show the menu item
      if (versionIds.length === 0) {
        return undefined
      }

      return {
        label: 'Version data',
        icon: 'database',
        command: () => {
          callbacks?.onOpenVersionDetail?.(versionIds)
        },
        hidden: cell.isGroup,
      }
    },
    [entitiesMap, callbacks],
  )

  // Add to list context menu item
  const addToListItem: ContextMenuItemConstructor = useCallback(
    (_e: any, cell: any, _selected: any, meta: any) => {
      // Get selected entity IDs from meta
      const selectedEntityIds = meta.selectedRows.length > 0 ? meta.selectedRows : [cell.entityId]

      // Transform to ListEntityInput[], resolving products to their featuredVersion
      const versionEntities: { entityId: string; entityType: string; hasReviewables?: boolean }[] =
        []
      let singleVersionName: string | undefined

      for (const entityId of selectedEntityIds) {
        const entity = entitiesMap.get(entityId)
        if (!entity) continue

        if (entity.entityType === 'version') {
          versionEntities.push({
            entityId: entity.id,
            entityType: 'version',
            hasReviewables: (entity as any).hasReviewables,
          })
          if (versionEntities.length === 1) singleVersionName = entity.name
        } else if (entity.entityType === 'product' && 'featuredVersion' in entity) {
          const product = entity as any
          if (product.featuredVersion?.id) {
            versionEntities.push({
              entityId: product.featuredVersion.id,
              entityType: 'version',
              hasReviewables: product.featuredVersion.hasReviewables,
            })
            if (versionEntities.length === 1) singleVersionName = product.featuredVersion.name
          }
        }
      }

      if (versionEntities.length === 0) {
        return { id: 'add-to-list', label: 'Add to list', icon: 'list', disabled: true, items: [] }
      }

      const label =
        versionEntities.length === 1 && singleVersionName
          ? `Add to list (${singleVersionName})`
          : undefined

      return buildAddToListItem('version', versionEntities, label)
    },
    [entitiesMap, buildAddToListItem],
  )

  // Delete version context menu item
  const deleteVersionItem: ContextMenuItemConstructor = useCallback(
    (_e: any, cell: any, _selected: any, meta: any) => {
      // prefer cell selection, fall back to row/checkbox selection, then the clicked cell
      const selectedEntityIds = resolveSelectedEntityIds(meta, cell)

      // Filter to only version entities
      const versionIds: string[] = []
      const versionNames: string[] = []

      for (const entityId of selectedEntityIds) {
        const entity = entitiesMap.get(entityId)
        if (entity && entity.entityType === 'version') {
          versionIds.push(entity.id)
          versionNames.push(entity.name)
        }
      }

      // If no versions selected, don't show the menu item
      if (versionIds.length === 0) {
        return undefined
      }

      const isSingle = versionIds.length === 1
      const label = isSingle
        ? `Delete version (${versionNames[0]})`
        : `Delete ${versionIds.length} versions`

      return {
        label,
        icon: 'delete',
        danger: true,
        command: () => handleDeleteVersion(versionIds, versionNames),
        hidden: cell.columnId !== 'name' || cell.isGroup,
      }
    },
    [entitiesMap, handleDeleteVersion],
  )

  // Delete product context menu item
  const deleteProductItem: ContextMenuItemConstructor = useCallback(
    (_e: any, cell: any, _selected: any, meta: any) => {
      // prefer cell selection, fall back to row/checkbox selection, then the clicked cell
      const selectedEntityIds = resolveSelectedEntityIds(meta, cell)

      // Filter to only product entities
      const productIds: string[] = []
      const productNames: string[] = []

      for (const entityId of selectedEntityIds) {
        const entity = entitiesMap.get(entityId)
        if (entity && entity.entityType === 'product') {
          productIds.push(entity.id)
          productNames.push(entity.name)
        }
      }

      // If no products selected, don't show the menu item
      if (productIds.length === 0) {
        return undefined
      }

      const isSingle = productIds.length === 1
      const label = isSingle
        ? `Delete product (${productNames[0]})`
        : `Delete ${productIds.length} products`

      return {
        label,
        icon: 'delete',
        danger: true,
        command: () => handleDeleteProduct(productIds, productNames),
        hidden: cell.columnId !== 'name' || cell.isGroup,
      }
    },
    [entitiesMap, handleDeleteProduct],
  )

  // items addons contribute (entityMenuItem slot): `top` first, the rest above delete
  const tableState = useProjectTableState()
  const addonTopItems = useAddonEntityMenuItems('products', 'top', tableState)
  const addonItems = useAddonEntityMenuItems('products', 'bottom', tableState)

  return {
    showDetailsItem,
    openViewerItem,
    openInOverviewItem,
    actionsItem,
    uploadVersionItem,
    addToListItem,
    productDetailItem,
    versionDetailItem,
    deleteVersionItem,
    deleteProductItem,
    addonTopItems,
    addonItems,
  }
}
