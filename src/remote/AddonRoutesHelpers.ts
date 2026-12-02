// Full-page routes addons contribute (project.route, studio.route of @ynput/ayon-addon). They come
// from the manifests, which load at start up, so they are never deferred like the legacy `Route`
// remote modules: a route's component loads as soon as it opens. AppRoutes renders them and the
// app hides its header on them, both from this list.
import { useMemo } from 'react'
import { matchPath, useLocation } from 'react-router-dom'
import { useContributions } from '@ynput/ayon-addon'
import type { Contribution } from '@ynput/ayon-addon'
import { BUILT_IN_MODULES as PROJECT_MODULES } from '@pages/ProjectPage/ProjectPageHelpers'
import { BUILT_IN_MODULES as DASHBOARD_MODULES } from '@pages/UserDashboardPage/UserDashboardPageHelpers'

type RouteSlot = 'project.route' | 'studio.route'

export interface AddonRoute<S extends RouteSlot> {
  contribution: Contribution<S>
  /** the full path, as the router takes it */
  path: string
}

// one warning per clash, not one per render
const warned = new Set<string>()

const warnOnce = (route: Contribution<RouteSlot>, reason: string) => {
  const key = `${route.slot}:${route.key}`
  if (warned.has(key)) return
  warned.add(key)
  console.warn(
    `[addon ${route.addon.name}] route "${route.id}" (${route.slot}) is not shown: ${reason}`,
  )
}

/**
 * The routes that get registered. A route's first segment can't be one of AYON's tabs or another
 * addon's page id under the same base, which it would take over (a static segment outranks the
 * pages' `:module`); the addon's own page id is fine. Of two routes with the same path, the first wins.
 */
const allowedRoutes = <S extends RouteSlot>(
  routes: Contribution<S>[],
  base: string,
  builtIn: string[],
  pages: Contribution<'project.page' | 'studio.page'>[],
): AddonRoute<S>[] => {
  const taken = new Set<string>()
  return routes
    .filter((route) => {
      const segment = route.path.split('/')[0]
      if (builtIn.includes(segment) || segment === 'addon') {
        warnOnce(route, `"${segment}" is AYON's own page`)
        return false
      }

      const page = pages.find((page) => page.id === segment)
      if (page && page.addon.name !== route.addon.name) {
        warnOnce(route, `"${segment}" is addon ${page.addon.name}'s page`)
        return false
      }

      // the same path whatever its params are named
      const pattern = route.path.replace(/:\w+/g, ':')
      if (taken.has(pattern)) {
        warnOnce(route, 'another route already uses that path')
        return false
      }

      taken.add(pattern)
      return true
    })
    .map((contribution) => ({ contribution, path: base + contribution.path }))
}

export const useAddonRoutes = () => {
  const projectRoutes = useContributions('project.route')
  const studioRoutes = useContributions('studio.route')
  const { contributions: projectPages } = useContributions('project.page')
  const { contributions: studioPages } = useContributions('studio.page')

  return useMemo(
    () => ({
      projectRoutes: allowedRoutes(
        projectRoutes.contributions,
        '/projects/:projectName/',
        PROJECT_MODULES,
        projectPages,
      ),
      studioRoutes: allowedRoutes(
        studioRoutes.contributions,
        '/dashboard/',
        DASHBOARD_MODULES,
        studioPages,
      ),
      // the manifests are still loading: an addon route may not be registered yet
      isLoading: projectRoutes.isLoading || studioRoutes.isLoading,
    }),
    [projectRoutes, studioRoutes, projectPages, studioPages],
  )
}

/** The current URL is an addon route: the page is the addon's alone, without AYON's header. */
export const useIsAddonRoute = () => {
  const { projectRoutes, studioRoutes } = useAddonRoutes()
  const { pathname } = useLocation()
  return [...projectRoutes, ...studioRoutes].some(({ path }) => !!matchPath(path, pathname))
}
