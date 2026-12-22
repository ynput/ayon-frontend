import type { ViewerTarget } from '@state/viewer'

export type SessionEntities = { entityType: 'version' | 'folder' | 'task'; entityIds: string[] }

/** The targets as entities of one type a review session can be made from, or undefined. */
export const getSessionEntities = (targets: ViewerTarget[]): SessionEntities | undefined => {
  // a version target also has the ids of its product and folder
  const types = [
    ['version', targets.map((t) => t.versionId)],
    ['task', targets.map((t) => !t.versionId && t.taskId)],
    ['folder', targets.map((t) => !t.versionId && !t.taskId && !t.productId && t.folderId)],
  ] as const
  for (const [entityType, ids] of types) {
    const entityIds = ids.flatMap((id) => id || [])
    if (entityIds.length === targets.length) return { entityType, entityIds }
  }
  return undefined
}
