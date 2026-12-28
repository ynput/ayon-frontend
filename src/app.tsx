import ayonClient from '@/ayon'
import { ErrorBoundary } from 'react-error-boundary'
import { useEffect, useState, Suspense, useMemo, lazy } from 'react'

import { useAppDispatch, useAppSelector } from '@state/store'
import {
  BrowserRouter,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import { QueryParamProvider } from 'use-query-params'
import { ReactRouter6Adapter } from 'use-query-params/adapters/react-router-6'

// pages
import ErrorPage from '@pages/ErrorPage'
import LoadingPage from '@pages/LoadingPage'
import PageSkeleton from '@components/PageSkeleton'
// pages for logged out users and the first start: logged in loads don't need them
const LoginPage = lazy(() => import('@pages/LoginPage'))
const OnBoardingPage = lazy(() => import('@pages/OnBoarding'))
const LauncherAuthPage = lazy(() => import('@pages/LauncherAuthPage'))
const TrialEnded = lazy(() => import('@containers/TrialEnded/TrialEnded'))
const PasswordResetPage = lazy(() => import('@pages/PasswordResetPage'))
const AcceptInvitePage = lazy(() => import('@pages/AcceptInvitePage'))
const DetailsPipPage = lazy(() => import('@pages/DetailsPipPage/DetailsPipPage'))
const CompleteProfilePrompt = lazyComponent(() =>
  import('@components/CompleteProfilePrompt/CompleteProfilePrompt').then((m) => m.default),
)
const TrialBanner = lazyComponent(() =>
  import('@components/TrialBanner/TrialBanner').then((m) => m.default),
)

// components
import ErrorFallback from '@components/ErrorFallback'
import { GlobalContextMenu, ContextMenuProvider } from '@shared/containers/ContextMenu'
import Favicon from '@components/Favicon/Favicon'
import { toast } from 'react-toastify'
import { NavArrangementHost } from '@containers/Navigation/NavArrangement'
import { HideOnAddonRoute } from './remote/HideOnAddonRoute'

// context
import { NotificationsProvider, PasteProvider, RestartProvider, ShortcutsProvider } from '@context'
import { PiPProvider } from '@shared/context'
import {
  RemoteModulesProvider,
  DetailsPanelProvider,
  GlobalProvider,
  SubtasksModulesProvider,
  useSubtasksModulesContext,
} from '@shared/context'
import { PowerpackProvider } from '@shared/context'
import {
  MenuProvider,
  URIProvider,
  DeleteEntitiesProvider,
  TableExportProvider,
} from '@shared/context'
import { consumeUriHandoff, lazyComponent } from '@shared/util'

// containers
import Header from '@containers/header'
import AppDialogs from '@containers/AppDialogs'
import FileUploadPreviewContainer from '@containers/FileUploadPreviewContainer'
import { ViewerDialog } from '@containers/Viewer'

// state
import { login } from '@state/user'

// queries
import { useLazyGetSiteInfoQuery, useGetYnputCloudInfoQuery } from '@shared/api'
import { usersApi } from '@shared/api/generated'
import { systemQueries } from '@shared/api'
import { takeEarlySiteInfo } from '@helpers/earlySiteInfo'
import { withServiceUserAccess } from '@helpers/serviceUser'
import { getAuthReturn } from '@helpers/authReturn'

// hooks
import useTooltip from '@hooks/Tooltip/useTooltip'
import { useAppTheme } from '@hooks/useAppTheme'
import ReleaseInstallerDialog from '@containers/ReleaseInstallerDialog/ReleaseInstallerOutlet'
import getTrialEnd from '@components/TrialBanner/helpers/getTrialEnd'
import {
  DetailsPanelFloating,
  goToFrameFromPip,
  isDetailsPipPage,
  openViewerFromPip,
  usePipNavigate,
} from '@shared/containers'
import { FeedbackProvider, SplitterStyles } from '@shared/components'
import AppRemoteLoader from './remote/AppRemoteLoader'
import AppAddonServices from './remote/AppAddonServices'
import { AddonDialogOutlet } from '@shared/components/AddonLayout/AddonDialogOutlet'
import { AddonHostImport, AddonHostNavigation } from './remote/addonHost'
import { goToFrame, openViewer } from '@state/viewer'
import { onCommentImageOpen } from '@state/context'
import AppRoutes from './containers/AppRoutes'
import { NavRail } from '@containers/Navigation'
import type { DetailsPanelProviderProps } from '@shared/context'
import { ImportDialogProvider } from '@containers/ImportDialog/context/ImportDialogProvider'
import ImportDialog from '@containers/ImportDialog/ImportDialogOutlet'

// Wrapper component to get SubtasksManager from SubtasksModulesContext and pass it to DetailsPanelProvider
const DetailsPanelProviderWithSubtasks = (
  props: Omit<DetailsPanelProviderProps, 'children'> & { children: React.ReactNode },
) => {
  const { SubtasksManager } = useSubtasksModulesContext()
  return (
    <DetailsPanelProvider {...props} SubtasksManager={SubtasksManager}>
      {props.children}
    </DetailsPanelProvider>
  )
}

// the picture-in-picture details panel (an iframe): only the panel, and the viewer and other
// pages open in the main window. Read once, so a navigation inside the frame keeps the panel.
const isDetailsPip = isDetailsPipPage()

const App = () => {
  const user = useAppSelector((state) => state.user) // NOTE: careful, this does not contain uiExposureLevel on first login!!
  const viewer = useAppSelector((state) => state.viewer) || []
  const dispatch = useAppDispatch()
  // Mount LoginPage only after the initial site check. Otherwise it consumes
  // the link, unmounts and loses its pending sign-in state.
  const [loading, setLoading] = useState(true)
  const [serverError, setServerError] = useState(false)
  const [isOnboarding, setIsOnboarding] = useState(false)
  const [noAdminUser, setNoAdminUser] = useState(false)

  useAppTheme()

  //   handlers for details panel
  const onOpenImage = (args: any) => {
    dispatch(onCommentImageOpen(args))
  }

  const onGoToFrame = (frame: number) => {
    if (isDetailsPip) goToFrameFromPip(frame)
    else dispatch(goToFrame(frame))
  }

  const onOpenViewer = (args: any) => {
    if (isDetailsPip) openViewerFromPip(args)
    else dispatch(openViewer(args))
  }

  const handlerProps = {
    onOpenImage,
    onGoToFrame,
    onOpenViewer,
  }

  // axios requests read the token from localStorage themselves (@shared/util/axios)
  const storedAccessToken = localStorage.getItem('accessToken')

  // Call /api/info to check whether the user is logged in
  // and to acquire server settings
  const [getInfo] = useLazyGetSiteInfoQuery()

  // get subscriptions info
  const { data: ynputConnect } = useGetYnputCloudInfoQuery(undefined, { skip: !user.name })
  const trialEnd = getTrialEnd(ynputConnect?.subscriptions)
  const isTrialing = !!trialEnd

  useEffect(() => {
    setLoading(true)

    // use the request index.html started when there is one
    takeEarlySiteInfo()
      .then(async (early) => {
        if (!early) return getInfo({ full: true }).unwrap()
        await dispatch(systemQueries.util.upsertQueryData('getSiteInfo', { full: true }, early))
        return early
      })
      .then((response) => {
        setNoAdminUser(!!response?.noAdminUser)

        if (response.onboarding) {
          setIsOnboarding(true)
        } else {
          setIsOnboarding(false)
        }

        if (response.user) {
          const user = withServiceUserAccess(response.user)
          // /api/info already returns the current user: seed it so /api/users/me isn't
          // requested again before the routes can render
          dispatch(usersApi.util.upsertQueryData('getCurrentUser', undefined, user))
          dispatch(
            login({
              user,
              accessToken: storedAccessToken,
            }),
          )

          // clear any auth-redirect-params local storage
          localStorage.removeItem('auth-redirect-params')

          if (!response.attributes?.length) {
            toast.error('Unable to load attributes. Something is wrong')
          }

          ayonClient.settings = {
            // @ts-ignore
            attributes: response.attributes,
            sites: response.sites,
            version: response.version,
          }
        }
      })
      .catch((err) => {
        console.error(err)
        setServerError(err?.status)
      })
      .finally(() => {
        setLoading(false)
      })
  }, [dispatch, storedAccessToken, isOnboarding])

  const [handleMouse, tooltipComponent] = useTooltip()

  useEffect(() => {
    const body = document.body

    // attach mouseOver event listener to body element
    // @ts-ignore
    body.addEventListener('mouseover', handleMouse)

    // cleanup
    return () => {
      // @ts-ignore
      body.removeEventListener('mouseover', handleMouse)
    }
  }, [])

  const isUser = user?.data?.isUser
  const hasProfile = !!(user?.attrib?.email?.trim() || user?.attrib?.fullName?.trim())

  // DEFINE ALL HIGH LEVEL COMPONENT PAGES HERE
  const mainComponent = useMemo(
    () => (
      <>
        <Favicon />
        <SplitterStyles />
        <Suspense fallback={<LoadingPage />}>
          <GlobalProvider>
            <FeedbackProvider>
              <RestartProvider>
                <RemoteModulesProvider skip={!user.name}>
                  <PowerpackProvider>
                    <SubtasksModulesProvider>
                      <ContextMenuProvider>
                        <GlobalContextMenu />
                        <PasteProvider>
                          <BrowserRouter>
                            <MenuProvider useNavigate={useNavigate}>
                              <QueryParamProvider
                                adapter={ReactRouter6Adapter}
                                options={{
                                  updateType: 'replaceIn',
                                }}
                              >
                                <URIProvider>
                                  <DetailsPanelProviderWithSubtasks
                                    {...handlerProps}
                                    user={user}
                                    viewer={viewer}
                                    dispatch={dispatch}
                                    useLocation={useLocation}
                                    useNavigate={isDetailsPip ? usePipNavigate : useNavigate}
                                    useParams={useParams}
                                    useSearchParams={useSearchParams}
                                  >
                                    <NotificationsProvider>
                                      <ShortcutsProvider>
                                        <PiPProvider>
                                          <ImportDialogProvider>
                                            <DeleteEntitiesProvider>
                                              <TableExportProvider>
                                                {isDetailsPip ? (
                                                  <>
                                                    <AppDialogs />
                                                    <FileUploadPreviewContainer />
                                                    <AddonHostNavigation />
                                                    <DetailsPipPage />
                                                  </>
                                                ) : (
                                                  <>
                                                    <ViewerDialog />
                                                    <AppDialogs />
                                                    <ImportDialog />
                                                    <FileUploadPreviewContainer />
                                                    <ReleaseInstallerDialog />
                                                    {!hasProfile && <CompleteProfilePrompt />}
                                                    <NavArrangementHost>
                                                      <div className="app-body">
                                                        <HideOnAddonRoute>
                                                          <NavRail />
                                                        </HideOnAddonRoute>
                                                        <div className="app-main">
                                                          <HideOnAddonRoute>
                                                            <Header />
                                                          </HideOnAddonRoute>
                                                          <div className="app-page">
                                                            {/* a page's code loading: in the page's area, not over the whole window */}
                                                            <Suspense
                                                              fallback={<PageSkeleton tabs />}
                                                            >
                                                              <AppRoutes />
                                                            </Suspense>
                                                          </div>
                                                        </div>
                                                      </div>
                                                    </NavArrangementHost>
                                                    <DetailsPanelFloating />
                                                    <AppRemoteLoader />
                                                    <AppAddonServices />
                                                    <AddonDialogOutlet />
                                                    <AddonHostNavigation />
                                                    <AddonHostImport />
                                                    <HideOnAddonRoute>
                                                      {isTrialing && <TrialBanner />}
                                                    </HideOnAddonRoute>
                                                  </>
                                                )}
                                              </TableExportProvider>
                                            </DeleteEntitiesProvider>
                                          </ImportDialogProvider>
                                        </PiPProvider>
                                      </ShortcutsProvider>
                                    </NotificationsProvider>
                                  </DetailsPanelProviderWithSubtasks>
                                </URIProvider>
                              </QueryParamProvider>
                            </MenuProvider>
                          </BrowserRouter>
                        </PasteProvider>
                      </ContextMenuProvider>
                    </SubtasksModulesProvider>
                  </PowerpackProvider>
                </RemoteModulesProvider>
              </RestartProvider>
            </FeedbackProvider>
          </GlobalProvider>
        </Suspense>
      </>
    ),
    [user, isUser, isTrialing, hasProfile, user.name],
  )

  const loadingComponent = useMemo(() => <LoadingPage />, [])

  useEffect(() => {
    if (user.name && user.redirectUrl) {
      window.location.href = user.redirectUrl
      //dispatch(clearRedirectUrl())
    }
  }, [user.name, user.redirectUrl, dispatch])

  // The authorization server sent the browser here to log in: go back to it.
  // The login stored the access token cookie, which is how it knows the user.
  const authReturn = getAuthReturn(window.location.search, window.location.origin)
  useEffect(() => {
    if (user.name && authReturn) window.location.replace(authReturn)
  }, [user.name, authReturn])

  const errorComponent = useMemo(
    () => <ErrorPage message="Server connection failed" />,
    [serverError],
  )

  const onboardingComponent = useMemo(
    () => (
      <BrowserRouter>
        <QueryParamProvider
          adapter={ReactRouter6Adapter}
          options={{
            updateType: 'replaceIn',
          }}
        >
          <Suspense fallback={<LoadingPage />}>
            <OnBoardingPage
              noAdminUser={noAdminUser}
              onFinish={() => setIsOnboarding(false)}
              isOnboarding={isOnboarding || noAdminUser}
            />
          </Suspense>
        </QueryParamProvider>
      </BrowserRouter>
    ),
    [isOnboarding, noAdminUser],
  )

  // Then use the state of the app to determine which component to render

  if (loading) return loadingComponent

  // Get authorize_url from query params
  const urlParams = new URLSearchParams(window.location.search)
  const authRedirect = urlParams.get('auth_redirect')
  // return launcher auth flow
  if (authRedirect)
    return (
      <Suspense fallback={loadingComponent}>
        <LauncherAuthPage user={user} redirect={authRedirect} />
      </Suspense>
    )

  if (window.location.pathname.startsWith('/passwordReset')) {
    if (!user.name)
      return (
        <Suspense fallback={loadingComponent}>
          <PasswordResetPage />
        </Suspense>
      )
    else window.history.replaceState({}, document.title, '/')
  } else if (window.location.pathname.startsWith('/acceptInvite')) {
    if (!user.name)
      return (
        <Suspense fallback={loadingComponent}>
          <AcceptInvitePage />
        </Suspense>
      )
    else window.history.replaceState({}, document.title, '/')
  }

  const isTokenAuth = () => {
    // User is trying to log in with a token
    // we need to show the login page, that handles sso
    // callbacks in order to parse the token and overwrite
    // existing session if needed
    const provider = window.location.pathname.split('/')
    return provider[1] === 'login' && provider[2] === '_token'
  }

  // User is not logged in
  if (!user.name && !noAdminUser) {
    return (
      <>
        <Suspense fallback={loadingComponent}>
          <LoginPage isFirstTime={isOnboarding} />
        </Suspense>
        {tooltipComponent}
      </>
    )
  }

  if (isTokenAuth()) {
    return (
      <Suspense fallback={loadingComponent}>
        <LoginPage isFirstTime={isOnboarding} />
      </Suspense>
    )
  }

  // Logged in and on the way back to the authorization server (see the effect above)
  if (user.name && authReturn) return loadingComponent

  // Trial has finished and it's a cloud-managed instance, show trial ended page
  if (trialEnd && trialEnd < new Date() && ynputConnect?.managed) {
    return (
      <GlobalProvider>
        <FeedbackProvider>
          <BrowserRouter>
            <Suspense fallback={loadingComponent}>
              <TrialEnded orgName={ynputConnect?.orgName} />
            </Suspense>
          </BrowserRouter>
        </FeedbackProvider>
      </GlobalProvider>
    )
  }

  // user needs to go through onboarding
  if (isOnboarding || noAdminUser) {
    return (
      <>
        {onboardingComponent}
        {tooltipComponent}
      </>
    )
  }

  if (window.location.pathname.startsWith('/login')) {
    // already logged in, but stuck on the login page
    window.history.replaceState({}, document.title, '/')
    return isOnboarding ? null : loadingComponent
  }

  // stuck on onboarding page
  if (window.location.pathname.startsWith('/onboarding')) {
    window.history.replaceState({}, document.title, '/settings/bundles?bundle=latest')
    return loadingComponent
  }

  if (serverError && !noAdminUser) return <FeedbackProvider>{errorComponent}</FeedbackProvider>

  // only once authenticated (LoginPage stores the full url for the post-login redirect),
  // but still before <BrowserRouter> renders so the router never sees the handoff param
  consumeUriHandoff()

  return (
    <>
      {import.meta.env.DEV ? (
        mainComponent
      ) : (
        <ErrorBoundary FallbackComponent={ErrorFallback}>{mainComponent}</ErrorBoundary>
      )}

      {tooltipComponent}
    </>
  )
}

export default App
