import { createContext } from 'react'
import type { ActionContext, BaseActionManifest } from '@shared/api'
import type { BundleMode } from '@shared/util/getBundleMode'

export interface EntityActionsMenuContextValue {
  bundleMode: BundleMode
  runAction: (action: BaseActionManifest, context: ActionContext | null) => void
}

export const EntityActionsMenuContext = createContext<EntityActionsMenuContextValue | null>(null)
