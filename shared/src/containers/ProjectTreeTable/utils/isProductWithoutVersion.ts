import type { EntityMap } from '../types/table'

// product details and viewer show the featured version, so there is nothing to open without one
// entities queried without the field (e.g. list items) are unknown, not version-less
export const isProductWithoutVersion = (entity: EntityMap | undefined): boolean =>
  entity?.entityType === 'product' && 'featuredVersion' in entity && !entity.featuredVersion
