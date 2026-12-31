import { useMemo, useRef, type ReactNode } from 'react'
import type { ActionTriggersProps } from '@shared/hooks/useActionTriggers'
import type { BundleMode } from '@shared/util/getBundleMode'
import {
  EntityActionsMenuContext,
  type EntityActionsMenuContextValue,
} from './EntityActionsMenuContextInstance'
import { useRunAction } from './useRunAction'

export interface EntityActionsMenuProviderProps extends ActionTriggersProps {
  children: ReactNode
  bundleMode: BundleMode
  /** without it, menus only have the "Review" item their page adds */
  buildReviewItem?: EntityActionsMenuContextValue['buildReviewItem']
}

/**
 * Runs the actions picked in right-click menus (useEntityActionsMenuItems). It is above the pages, so
 * an action's form stays open when the menu, or the row it was opened on, is gone.
 * The menus list and run actions with AYON's API client: the store and GlobalProvider go above this
 * and above the ContextMenuProvider. A page outside AYON (the browser extension) sets `urlHost`.
 */
export const EntityActionsMenuProvider = ({
  children,
  bundleMode,
  buildReviewItem,
  ...triggers
}: EntityActionsMenuProviderProps) => {
  const { runAction, formDialog } = useRunAction(triggers)

  // the menu is built once per right-click and the value stays the same across page changes, so
  // it calls the latest one through a ref
  const runActionRef = useRef(runAction)
  runActionRef.current = runAction
  const value = useMemo<EntityActionsMenuContextValue>(
    () => ({
      bundleMode,
      buildReviewItem,
      runAction: (action, context) => void runActionRef.current(action, context),
    }),
    [bundleMode, buildReviewItem],
  )

  return (
    <EntityActionsMenuContext.Provider value={value}>
      {children}
      {formDialog}
    </EntityActionsMenuContext.Provider>
  )
}
