import type { EntityMap } from '../types/table'

// gets parents id of an entity when using the viewer
export const getEntityViewierIds = (entity: EntityMap): { [id: string]: string } => {
  const targetIds = {
    [entity.entityType + 'Id']: entity.entityId,
  }
  // if version, also include productId and folderId
  if (entity.entityType === 'version') {
    if ('product' in entity && entity.product?.id) {
      targetIds.productId = entity.product?.id
      if ('folder' in entity.product && entity.product?.folder?.id) {
        targetIds.folderId = entity.product?.folder.id
      }
    }
  }
  return targetIds
}

export type ViewerTargetIds = {
  taskId?: string
  folderId?: string
  productId?: string
  versionId?: string
  // several versions, played one after another on the viewer's timeline
  versionIds?: string[]
  // several entities to play the same way; the host picks the version of a task, folder or
  // product without a featured version
  timelineTargets?: ViewerTargetIds[]
  // two entities compared in the viewer, the first against the second; the host picks the
  // version of a task, folder or product without a featured version
  compareTargets?: ViewerTargetIds[]
}

// the version a selected entity plays on a timeline: a version itself, or a product's featured
// version (products on the versions page carry it)
const getPlayedVersion = (entity: EntityMap): ViewerTargetIds | undefined => {
  if (entity.entityType === 'version') return getEntityViewierIds(entity)
  if (entity.entityType !== 'product' || !('featuredVersion' in entity)) return undefined
  const featured = entity.featuredVersion as { id?: string } | null | undefined
  if (!featured?.id) return undefined
  return { versionId: featured.id, productId: entity.entityId, folderId: entity.folderId }
}

const getPlayedTarget = (entity: EntityMap): ViewerTargetIds =>
  getPlayedVersion(entity) ?? getEntityViewierIds(entity)

/**
 * The viewer target for several entities, given in table order. With two or more versions among
 * them (or products with a featured version), those versions, which the viewer plays one after
 * another on a timeline. Otherwise (e.g. folders or tasks) the first entity, with all of them as
 * `timelineTargets` for the host to find their versions.
 */
export const getEntitiesViewerIds = (entities: EntityMap[]): ViewerTargetIds | undefined => {
  const versions = entities.flatMap((entity) => getPlayedVersion(entity) ?? [])
  if (versions.length < 2) {
    if (entities.length < 2) return entities[0] && getEntityViewierIds(entities[0])
    return {
      ...getEntityViewierIds(entities[0]),
      timelineTargets: entities.map(getPlayedTarget),
    }
  }
  return { ...versions[0], versionIds: versions.flatMap((version) => version.versionId ?? []) }
}

/** The viewer target comparing exactly two entities, the first against the second. */
export const getCompareViewerIds = (entities: EntityMap[]): ViewerTargetIds | undefined => {
  if (entities.length !== 2) return undefined
  return {
    compareTargets: entities.map(getPlayedTarget),
  }
}
