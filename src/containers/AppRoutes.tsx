import { FC, ReactNode, Suspense, lazy, useCallback, useEffect, useState } from 'react'
import { useParams, useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { Navigate, Route, Routes } from 'react-router-dom'

import ProtectedRoute from '@containers/ProtectedRoute'
const MarketPage = lazy(() => import('@pages/MarketPage'))
const InboxPage = lazy(() => import('@pages/InboxPage'))
const ProjectPage = lazy(() => import('@pages/ProjectPage/ProjectPage'))
const ProjectManagerPage = lazy(() => import('@pages/ProjectManagerPage'))
const ExplorerPage = lazy(() => import('@pages/ExplorerPage'))
const APIDocsPage = lazy(() => import('@pages/APIDocsPage'))
const AccountPage = lazy(() => import('@pages/AccountPage'))
const SettingsPage = lazy(() => import('@pages/SettingsPage'))
const EventsPage = lazy(() => import('@pages/EventsPage'))
const ServicesPage = lazy(() => import('@pages/ServicesPage'))
const UserDashboardPage = lazy(() => import('@pages/UserDashboardPage'))
const ErrorPage = lazy(() => import('@pages/ErrorPage'))
const EditorPlaygroundPage = lazy(() => import('@pages/EditorPlaygroundPage'))
const AddonProjectRoute = lazy(() =>
  import('@/remote/AddonRoutes').then((m) => ({ default: m.AddonProjectRoute })),
)
const AddonStudioRoute = lazy(() =>
  import('@/remote/AddonRoutes').then((m) => ({ default: m.AddonStudioRoute })),
)

import { useLoadRemotePages } from '../remote/useLoadRemotePages'
import { useAddonRoutes } from '../remote/AddonRoutesHelpers'
import { usePrefetchPage } from '../remote/usePrefetchPage'
import { EXPOSURE } from '@ynput/ayon-addon'
import type { Contribution } from '@ynput/ayon-addon'

import LoadingPage from '@pages/LoadingPage'
import { RemoteAddon, useGlobalContext } from '@shared/context'
import { afterStartup } from '@shared/util'
import { toast } from 'react-toastify'

interface AppRoutesProps {}

// for paths an addon route may take over: load the addon routes straight away and
// show the loading page until they are ready, instead of the built in page underneath
const WaitForAddonRoutes = ({
  isLoading,
  onMount,
  children,
}: {
  isLoading: boolean
  onMount: () => void
  children: ReactNode
}) => {
  useEffect(() => {
    onMount()
  }, [onMount])

  return isLoading ? <LoadingPage /> : <>{children}</>
}

// an addon's route downloads next to AYON's part of the page. With a boundary of its own: the
// effect doesn't run while something inside the same one is still loading.
const PrefetchedRoute = ({
  contribution,
  children,
}: {
  contribution: Contribution<'project.route'> | Contribution<'studio.route'>
  children: ReactNode
}) => {
  usePrefetchPage(contribution)

  return <Suspense fallback={<LoadingPage />}>{children}</Suspense>
}

const AppRoutes: FC<AppRoutesProps> = () => {
  const { user } = useGlobalContext()
  const level = user?.uiExposureLevel ?? 0
  // dynamically import routes
  // these are added as they load, the built in routes don't wait for them
  const [loadRemoteRoutes, setLoadRemoteRoutes] = useState(false)
  const requestRemoteRoutes = useCallback(() => setLoadRemoteRoutes(true), [])
  const { remotePages, isLoading: isLoadingModules } = useLoadRemotePages({
    moduleKey: 'Route',
    skip: !loadRemoteRoutes,
  }) as { remotePages: RemoteAddon[]; isLoading: boolean }

  // full-page addon routes from the manifests (project.route, studio.route): never deferred,
  // their component loads when the route opens
  const { projectRoutes, studioRoutes, isLoading: isLoadingAddonRoutes } = useAddonRoutes()

  // legacy addon routes are rarely the page being opened, so they are loaded once the page has
  // rendered (this effect runs after the page's lazy chunk has resolved) to keep their (large)
  // bundles from competing with it
  useEffect(() => {
    if (loadRemoteRoutes || !user) return
    return afterStartup(requestRemoteRoutes)
  }, [loadRemoteRoutes, requestRemoteRoutes, user])

  if (!user) {
    return <LoadingPage />
  }

  const isLoadingRemoteRoutes = !loadRemoteRoutes || isLoadingModules || isLoadingAddonRoutes

  return (
    <Routes>
      {remotePages.map((remote) => (
        <Route
          key={remote.id}
          path={remote.path}
          element={
            <remote.component
              router={{
                ...{ useParams, useNavigate, useLocation, useSearchParams },
              }}
              toast={toast}
            />
          }
        />
      ))}
      {/* before AYON's routes: of two routes with the same path (reviews/:sessionId below), the first wins */}
      {projectRoutes.map(({ contribution, path }) => (
        <Route
          key={`project.route:${contribution.key}`}
          path={path}
          element={
            // users from level user, as the project pages, unless the route opens to lower levels
            // (Review's sessions to guests); the registry has already hidden it from lower ones
            <ProtectedRoute
              isAllowed={level >= (contribution.minExposureLevel ?? EXPOSURE.user)}
              redirectPath="/"
            >
              <PrefetchedRoute contribution={contribution}>
                <AddonProjectRoute contribution={contribution} />
              </PrefetchedRoute>
            </ProtectedRoute>
          }
        />
      ))}
      {studioRoutes.map(({ contribution, path }) => (
        <Route
          key={`studio.route:${contribution.key}`}
          path={path}
          element={
            <PrefetchedRoute contribution={contribution}>
              <AddonStudioRoute contribution={contribution} />
            </PrefetchedRoute>
          }
        />
      ))}
      <Route path="/" element={<Navigate replace to="/dashboard/tasks" />} />

      <Route path="/dashboard" element={<Navigate replace to="/dashboard/tasks" />} />
      <Route path="/dashboard/:module" element={<UserDashboardPage />} />
      <Route path="/dashboard/addon/:addonName" element={<UserDashboardPage />} />
      <Route path="/manageProjects" element={<ProjectManagerPage />} />
      <Route path="/manageProjects/:module" element={<ProjectManagerPage />} />
      {/* Allow reviews route for all levels */}
      {/* the review addon's route replaces this one with the review session */}
      <Route
        path={'/projects/:projectName/reviews/:sessionId'}
        element={
          <WaitForAddonRoutes isLoading={isLoadingRemoteRoutes} onMount={requestRemoteRoutes}>
            <ProtectedRoute
              isAllowed={level > 0}
              redirectPath="/"
              preserveParams={['uri', 'type', 'project', 'id', 'activity', 'sessionId']}
            >
              <ProjectPage />
            </ProtectedRoute>
          </WaitForAddonRoutes>
        }
      />
      <Route
        path={'/projects/:projectName'}
        element={
          <ProtectedRoute
            isAllowed={level >= 500}
            redirectPath="/"
            preserveParams={['uri', 'type', 'project', 'id', 'activity']}
          >
            <ProjectPage />
          </ProtectedRoute>
        }
      />
      <Route
        path={'/projects/:projectName/:module/*'}
        element={
          // A guest-accessible route can still arrive before the manifests finish loading.
          level < EXPOSURE.user && isLoadingAddonRoutes ? (
            <LoadingPage />
          ) : (
            <ProtectedRoute
              isAllowed={level >= EXPOSURE.user}
              redirectPath="/"
              preserveParams={['uri', 'type', 'project', 'id', 'activity']}
            >
              <ProjectPage />
            </ProtectedRoute>
          )
        }
      />
      <Route
        path={'/projects/:projectName/addon/:addonName'}
        element={
          <ProtectedRoute
            isAllowed={level >= 500}
            redirectPath="/"
            preserveParams={['uri', 'type', 'project', 'id', 'activity']}
          >
            <ProjectPage />
          </ProtectedRoute>
        }
      />
      <Route path="/settings" element={<Navigate replace to="/settings/anatomyPresets" />} />
      <Route path="/settings/:module" element={<SettingsPage />} />
      <Route
        path="/settings/addon/:addonName"
        element={
          <ProtectedRoute isAllowed={level >= 700} redirectPath="/">
            <SettingsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/services"
        element={
          <ProtectedRoute isAllowed={level >= 700} redirectPath="/">
            <ServicesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/market"
        element={
          <ProtectedRoute isAllowed={level >= 700} redirectPath="/">
            <MarketPage />
          </ProtectedRoute>
        }
      />

      <Route path="/inbox/:module" element={<InboxPage />} />
      <Route path="/inbox" element={<Navigate to="/inbox/important" />} />

      <Route path="/explorer" element={<ExplorerPage />} />
      <Route path="/doc/api" element={<APIDocsPage />} />
      <Route path="/account" element={<Navigate replace to="/account/profile" />} />
      <Route path="/account/:module" element={<AccountPage />} />
      <Route
        path="/events"
        element={
          <ProtectedRoute isAllowed={level >= 700} redirectPath="/">
            <EventsPage />
          </ProtectedRoute>
        }
      />
      {/* dev page for the lexical markdown editor */}
      <Route
        path="/dev/editor"
        element={
          <ProtectedRoute isAllowed={import.meta.env.DEV || level >= 700} redirectPath="/">
            <EditorPlaygroundPage />
          </ProtectedRoute>
        }
      />
      {/* an unknown path may be an addon route */}
      <Route
        path="*"
        element={
          <WaitForAddonRoutes isLoading={isLoadingRemoteRoutes} onMount={requestRemoteRoutes}>
            <ErrorPage code="404" />
          </WaitForAddonRoutes>
        }
      />
    </Routes>
  )
}

export default AppRoutes
