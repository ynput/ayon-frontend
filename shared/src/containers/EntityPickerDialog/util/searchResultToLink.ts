import type { ProjectSearchPickResult } from '@ynput/ayon-addon'
import type { SearchEntityLink } from '@shared/api'

/** `v003`, or `HERO` for the hero version (a negative number) */
export const getVersionName = (version: number) =>
  version < 0 ? 'HERO' : `v${String(version).padStart(3, '0')}`

/** A pick search result as the picker's own rows: name, parents, and its folder and product ids. */
export const searchResultToLink = (result: ProjectSearchPickResult): SearchEntityLink => {
  const { entityType, entityId, folder, task, product, version } = result
  const segments = (folder.path || '').split('/').filter(Boolean)

  let name = folder.name
  let label = folder.label || folder.name
  let subType: string | undefined = folder.folderType
  let parents = segments

  if (entityType === 'folder') {
    parents = segments.slice(0, -1)
  } else if (entityType === 'task' && task) {
    name = task.name
    label = task.label || task.name
    subType = task.taskType || undefined
  } else if (entityType === 'product' && product) {
    name = product.name
    label = product.name
    subType = product.productType || undefined
  } else if (entityType === 'version' && version) {
    name = getVersionName(version.version)
    label = name
    subType = undefined
    parents = product ? [...segments, product.name] : segments
  }

  return {
    id: entityId,
    name,
    label,
    entityType,
    parents,
    icon: undefined,
    subType,
    folderId: entityType === 'folder' ? undefined : folder.id,
    productId: entityType === 'version' ? product?.id : undefined,
    hasReviewables: entityType === 'version' ? version?.hasReviewables : undefined,
    thumbnail: entityType === 'product' ? undefined : { entityType, entityId },
  }
}
