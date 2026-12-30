import { useMemo, useRef, type ReactNode } from 'react'
import { useDetailsPanelContext } from '@shared/context'
import {
  EntityActionsMenuContext,
  type EntityActionsMenuContextValue,
} from './EntityActionsMenuContextInstance'
import { useRunAction } from './useRunAction'

/**
 * Runs the actions picked in right-click menus (useEntityActionsMenuItem). It is above the pages, so
 * an action's form stays open when the menu, or the row it was opened on, is gone.
 */
export const EntityActionsMenuProvider = ({ children }: { children: ReactNode }) => {
  const { useNavigate, useSearchParams, bundleMode } = useDetailsPanelContext()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { runAction, formDialog } = useRunAction({
    onNavigate: navigate,
    onSetSearchParams: setSearchParams,
    searchParams,
  })

  // the menu is built once per right-click and the value stays the same across page changes, so
  // it calls the latest one through a ref
  const runActionRef = useRef(runAction)
  runActionRef.current = runAction
  const value = useMemo<EntityActionsMenuContextValue>(
    () => ({
      bundleMode,
      runAction: (action, context) => void runActionRef.current(action, context),
    }),
    [bundleMode],
  )

  return (
    <EntityActionsMenuContext.Provider value={value}>
      {children}
      {formDialog}
    </EntityActionsMenuContext.Provider>
  )
}
