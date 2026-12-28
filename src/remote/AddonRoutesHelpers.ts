// Full-page routes addons contribute (project.route, studio.route of @ynput/ayon-addon). They come
// from the manifests, which load at start up, so they are never deferred like the legacy `Route`
// remote modules: a route's component loads as soon as it opens. AppRoutes renders them and the
// app hides its header on them, both from this list.
import { useMemo } from 'react'
import { matchPath, useLocation } from 'react-router-dom'
import { useContributions } from '@ynput/ayon-addon'
import {
  allowedRoutes,
  projectRoutePaths,
  RESERVED_ROOT_SEGMENTS,
  mayBeAddonRoute,
} from './addonRoutePaths'

export const useAddonRoutes = () => {
  const projectRoutes = useContributions('project.route')
  const studioRoutes = useContributions('studio.route')
  const { contributions: projectPages } = useContributions('project.page')

  return useMemo(
    () => ({
      projectRoutes: projectRoutePaths(projectRoutes.contributions, projectPages),
      studioRoutes: allowedRoutes(
        studioRoutes.contributions,
        '/',
        RESERVED_ROOT_SEGMENTS,
        // studio pages are under /dashboard, so a route at the root can't take their URLs
        [],
      ),
      // the manifests are still loading: an addon route may not be registered yet
      isLoading: projectRoutes.isLoading || studioRoutes.isLoading,
    }),
    [projectRoutes, studioRoutes, projectPages],
  )
}

/** The current URL is an addon route: the page is the addon's alone, without AYON's header. */
export const useIsAddonRoute = () => {
  const { projectRoutes, studioRoutes, isLoading } = useAddonRoutes()
  const { pathname } = useLocation()
  if (isLoading && mayBeAddonRoute(pathname)) return true
  return [...projectRoutes, ...studioRoutes].some(({ path }) => !!matchPath(path, pathname))
}
