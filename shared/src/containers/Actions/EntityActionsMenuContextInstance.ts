import { createContext } from 'react'
import type { ActionContext, BaseActionManifest } from '@shared/api'
import type { BundleMode } from '@shared/util/getBundleMode'

/** The entity types the "Review" item is for. */
export type ReviewEntityType = 'folder' | 'task' | 'version'

export const isReviewEntityType = (type?: string | null): type is ReviewEntityType =>
  type === 'folder' || type === 'task' || type === 'version'

export interface ReviewMenuEntity {
  entityId: string
  entityType: string | undefined
  hasReviewables?: boolean
}

export interface ReviewMenuItem {
  id: string
  label: string
  icon?: string
  command?: () => void
  items?: ReviewMenuItem[]
  disabled?: boolean
}

export interface EntityActionsMenuContextValue {
  /** the "Review" item for entities of one project; not set without the Review addon */
  buildReviewItem?: (
    projectName: string,
    entityType: ReviewEntityType,
    entities: ReviewMenuEntity[],
  ) => ReviewMenuItem
  bundleMode: BundleMode
  runAction: (action: BaseActionManifest, context: ActionContext | null) => void
}

export const EntityActionsMenuContext = createContext<EntityActionsMenuContextValue | null>(null)
