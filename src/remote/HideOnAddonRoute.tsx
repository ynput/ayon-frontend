import type { ReactNode } from 'react'
import { useIsAddonRoute } from './AddonRoutesHelpers'

/** Renders nothing on an addon's full-page route (project.route, studio.route): AYON's header, banners. */
export const HideOnAddonRoute = ({ children }: { children: ReactNode }) =>
  useIsAddonRoute() ? null : <>{children}</>
