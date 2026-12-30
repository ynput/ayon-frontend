import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit'
import { gqlApi } from '@shared/api/generated'

export interface SelectedEntityIds {
  folderIds: string[]
  taskIds: string[]
  versionIds: string[]
  productIds: string[]
}

// entityId → parent folderId, one map per entity type
export interface EntityParentMaps {
  taskFolderIds: Record<string, string>
  versionFolderIds: Record<string, string>
  productFolderIds: Record<string, string>
}

export interface ResolvedEntityParents extends SelectedEntityIds {
  parentMaps: EntityParentMaps
}

type AppDispatch = ThunkDispatch<unknown, unknown, UnknownAction>

/**
 * Resolves cross-entity parent references from raw entity IDs.
 * - Tasks → parent folderIds
 * - Versions → parent folderIds and taskIds
 * - Products → parent folderIds
 *
 * Returns a unified SelectedEntityIds where each array contains
 * both direct IDs and resolved parent IDs (deduplicated).
 */
export const resolveEntityParents = async (
  entityIds: SelectedEntityIds,
  projectName: string,
  dispatch: AppDispatch,
): Promise<ResolvedEntityParents> => {
  const folderIds = new Set(entityIds.folderIds)
  const taskIds = new Set(entityIds.taskIds)
  const versionIds = new Set(entityIds.versionIds)
  const productIds = new Set(entityIds.productIds)

  const taskFolderIds: Record<string, string> = {}
  const versionFolderIds: Record<string, string> = {}
  const productFolderIds: Record<string, string> = {}

  if (entityIds.taskIds.length || entityIds.versionIds.length || entityIds.productIds.length) {
    // only the parent ids: the table queries would also load every attribute
    const { project } = await dispatch(
      gqlApi.endpoints.GetEntityParents.initiate(
        {
          projectName,
          taskIds: entityIds.taskIds,
          versionIds: entityIds.versionIds,
          productIds: entityIds.productIds,
          taskCount: entityIds.taskIds.length,
          versionCount: entityIds.versionIds.length,
          productCount: entityIds.productIds.length,
          withTasks: !!entityIds.taskIds.length,
          withVersions: !!entityIds.versionIds.length,
          withProducts: !!entityIds.productIds.length,
        },
        // a fresh lookup each time (an entity may have moved since), without keeping a cache entry
        { subscribe: false, forceRefetch: true },
      ),
    ).unwrap()

    // Tasks → parent folderIds
    for (const { node: task } of project.tasks?.edges || []) {
      if (task.folderId) {
        folderIds.add(task.folderId)
        taskFolderIds[task.id] = task.folderId
      }
    }

    // Versions → parent folderIds, taskIds and productIds (hero versions are skipped)
    for (const { node: version } of project.versions?.edges || []) {
      if (version.version < 0) continue
      if (version.taskId) taskIds.add(version.taskId)
      productIds.add(version.product.id)
      if (version.product.folderId) {
        folderIds.add(version.product.folderId)
        versionFolderIds[version.id] = version.product.folderId
        productFolderIds[version.product.id] = version.product.folderId
      }
    }

    // Products → parent folderIds
    for (const { node: product } of project.products?.edges || []) {
      if (product.folderId) {
        folderIds.add(product.folderId)
        productFolderIds[product.id] = product.folderId
      }
    }
  }

  return {
    folderIds: [...folderIds],
    taskIds: [...taskIds],
    versionIds: [...versionIds],
    productIds: [...productIds],
    parentMaps: { taskFolderIds, versionFolderIds, productFolderIds },
  }
}
