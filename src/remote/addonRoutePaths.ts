import type { Contribution } from '@ynput/ayon-addon'
import { BUILT_IN_MODULES, PROJECT_TAB_OWNERS } from '../pages/ProjectPage/ProjectPageHelpers'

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

// first segments a studio route (at the root) can't take, lowercase as the router matches without
// case: AppRoutes' top-level routes, the pages outside it, and what the server serves itself.
// A new top-level route in AppRoutes goes here too.
export const RESERVED_ROOT_SEGMENTS = [
  'dashboard',
  'projects',
  'manageprojects',
  'settings',
  'services',
  'market',
  'inbox',
  'explorer',
  'doc',
  'account',
  'events',
  'dev',
  'login',
  'passwordreset',
  'acceptinvite',
  'onboarding',
  'api',
  'ws',
  'addons',
  'graphql',
  'graphiql',
  'docs',
  'static',
  'openapi',
]

/**
 * The routes that get registered. A route's first segment can't be one of AYON's tabs (or, at the
 * root, AYON's own URLs) or another addon's page id under the same base, which it would take over (a static segment outranks the
 * pages' `:module`); the addon's own page id, or a tab its addon owns, is fine. Of two routes with
 * the same path, the first wins.
 */
export const allowedRoutes = <S extends RouteSlot>(
  routes: Contribution<S>[],
  base: string,
  builtIn: string[],
  pages: Contribution<'project.page' | 'studio.page'>[],
  owned: Record<string, string> = {},
): AddonRoute<S>[] => {
  const taken = new Set<string>()
  return routes
    .filter((route) => {
      const segment = route.path.split('/')[0].toLowerCase()
      const owner = Object.hasOwn(owned, segment) ? owned[segment] : undefined
      if (owner && owner !== route.addon.name) {
        warnOnce(route, `"${segment}" is addon ${owner}'s`)
        return false
      }
      if (!owner && (builtIn.includes(segment) || segment === 'addon')) {
        warnOnce(route, `"${segment}" is AYON's own page`)
        return false
      }

      const page = pages.find((page) => page.id.toLowerCase() === segment)
      if (page && page.addon.name !== route.addon.name) {
        warnOnce(route, `"${segment}" is addon ${page.addon.name}'s page`)
        return false
      }

      // the same path whatever its params are named
      const pattern = route.path.toLowerCase().replace(/:\w+/g, ':')
      if (taken.has(pattern)) {
        warnOnce(route, 'another route already uses that path')
        return false
      }

      taken.add(pattern)
      return true
    })
    .map((contribution) => ({ contribution, path: base + contribution.path }))
}

export const projectRoutePaths = (
  routes: Contribution<'project.route'>[],
  pages: Contribution<'project.page'>[],
) => allowedRoutes(routes, '/projects/:projectName/', BUILT_IN_MODULES, pages, PROJECT_TAB_OWNERS)

// While manifests load, only hide the header where a full-page route could appear.
export const mayBeAddonRoute = (pathname: string) => {
  const [, root, , tab, child] = pathname.toLowerCase().split('/')
  if (root !== 'projects') return !!root && !RESERVED_ROOT_SEGMENTS.includes(root)
  if (tab === 'reviews') return !!child
  return !!tab && tab !== 'addon' && !BUILT_IN_MODULES.includes(tab)
}
