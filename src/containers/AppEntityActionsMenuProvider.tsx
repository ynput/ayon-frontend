import type { ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { EntityActionsMenuProvider } from '@shared/containers/Actions/EntityActionsMenuProvider'
import { useDetailsPanelContext } from '@shared/context'

/** Runs the web actions of right-click menus, with the app's router and bundle mode. */
export const AppEntityActionsMenuProvider = ({ children }: { children: ReactNode }) => {
  const { bundleMode } = useDetailsPanelContext()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  return (
    <EntityActionsMenuProvider
      bundleMode={bundleMode}
      onNavigate={navigate}
      searchParams={searchParams}
      onSetSearchParams={setSearchParams}
    >
      {children}
    </EntityActionsMenuProvider>
  )
}
