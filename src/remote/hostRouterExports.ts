// The client side of react-router that addons are given, as the host's own instances.
// The host runs a declarative <BrowserRouter> (app.tsx), so the data router APIs (loaders,
// fetchers, <Form>, createBrowserRouter) aren't here: they can't work under it.
// Not `import * as`: that keeps react-router's server, framework and data router code in the main
// bundle (about 370 KB). An export left out here is undefined in an addon that shares the router.
// The data router contexts are here although the host has no data router: libraries read them
// with useContext and expect null without one (use-query-params' adapter), not undefined.
import { dependencies } from '../../package.json'
import {
  BrowserRouter,
  HashRouter,
  Link,
  MemoryRouter,
  NavLink,
  Navigate,
  NavigationType,
  Outlet,
  Route,
  Router,
  Routes,
  UNSAFE_DataRouterContext,
  UNSAFE_DataRouterStateContext,
  UNSAFE_LocationContext,
  UNSAFE_NavigationContext,
  UNSAFE_RouteContext,
  createPath,
  createRoutesFromChildren,
  createRoutesFromElements,
  createSearchParams,
  generatePath,
  href,
  matchPath,
  matchRoutes,
  parsePath,
  renderMatches,
  resolvePath,
  useBeforeUnload,
  useHref,
  useInRouterContext,
  useLinkClickHandler,
  useLocation,
  useMatch,
  useNavigate,
  useNavigationType,
  useOutlet,
  useOutletContext,
  useParams,
  useResolvedPath,
  useRoutes,
  useSearchParams,
} from 'react-router-dom'

// react-router-dom re-exports react-router, so one object serves both package names
export const routerExports = {
  BrowserRouter,
  HashRouter,
  Link,
  MemoryRouter,
  NavLink,
  Navigate,
  NavigationType,
  Outlet,
  Route,
  Router,
  Routes,
  UNSAFE_DataRouterContext,
  UNSAFE_DataRouterStateContext,
  UNSAFE_LocationContext,
  UNSAFE_NavigationContext,
  UNSAFE_RouteContext,
  createPath,
  createRoutesFromChildren,
  createRoutesFromElements,
  createSearchParams,
  generatePath,
  href,
  matchPath,
  matchRoutes,
  parsePath,
  renderMatches,
  resolvePath,
  useBeforeUnload,
  useHref,
  useInRouterContext,
  useLinkClickHandler,
  useLocation,
  useMatch,
  useNavigate,
  useNavigationType,
  useOutlet,
  useOutletContext,
  useParams,
  useResolvedPath,
  useRoutes,
  useSearchParams,
}

// Both names must expose the host contexts from the first lookup. With an async get,
// a same-version remote can supply its own router during startup. Keep __esModule for
// older federation plugins, as in hostSharedModules.ts.
const routerModule = { __esModule: true, ...routerExports }
const routerShare = {
  lib: () => routerModule,
  shareConfig: { singleton: true, requiredVersion: false as const },
}

export const routerShares = {
  'react-router': { ...routerShare, version: dependencies['react-router'] },
  'react-router-dom': { ...routerShare, version: dependencies['react-router-dom'] },
}
