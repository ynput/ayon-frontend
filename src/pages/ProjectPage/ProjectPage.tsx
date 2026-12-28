import { useState, useEffect, useMemo, lazy, Suspense } from 'react'
import { useParams, useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '@state/store'
import { Button, Dialog, Toolbar } from '@ynput/ayon-react-components'
import DocumentTitle from '@components/DocumentTitle/DocumentTitle'
import useTitle from '@hooks/useTitle'
import PageSkeleton from '@components/PageSkeleton'
import { selectProject } from '@state/project'
import { getProjectDisplayName } from '@shared/util'
import AppNavLinks, { NavLinkItem } from '@containers/header/AppNavLinks'
import { usePrefetchViews } from '@shared/containers/Views'
import { Navigate } from 'react-router-dom'
import { useDetailsPanelContext, useGlobalContext, useProjectContext } from '@shared/context'
import { JsonViewer } from '@shared/components'
import HelpButton from '@components/HelpButton/HelpButton.tsx'
import { AddonProjectPage } from '@/remote/AddonPages'
import { useProjectDefaultTab } from '@hooks/useProjectDefaultTab'
import GuestUserPageLocked from '@components/GuestUserPageLocked'
import { ProjectContextProvider } from '@shared/context'
import { ViewPinsProvider } from '@shared/containers/Views'
import { PageViews, usePinnedTabRow } from '@containers/Navigation/pins/PinnedViews'
import { findBuiltInView, TASK_PROGRESS_VIEW } from '@containers/Navigation/pins/types'
import { arrangeTabs } from '@containers/Navigation/arrange'
import { useNavArrangement, useTabRowEdit } from '@containers/Navigation/NavArrangement'
import { ProjectPageRemote } from '@shared/components'
import { ProjectNewEntityHost } from './ProjectNewEntityHost'
import { ProjectPageContexts, ProjectPageProviders } from './ProjectPageProviders'
import {
  PROJECT_BUILT_IN_MODULES,
  findActiveItem,
  isHiddenOwnedPage,
  useProjectNavigation,
} from '@containers/Navigation'

// each tab's page loads when it is opened
const TAB_PAGES = {
  overview: () => import('../ProjectOverviewPage'),
  products: () => import('../VersionsProductsPage'),
  lists: () => import('../ProjectListsPage'),
  reviews: () => import('@pages/ProjectListsPage/ProjectReviewsPage'),
  workfiles: () => import('../WorkfilesPage'),
}
const VersionsProductsPage = lazy(TAB_PAGES.products)
const ProjectOverviewPage = lazy(TAB_PAGES.overview)
const ProjectAddon = lazy(() => import('../ProjectAddon'))
const WorkfilesPage = lazy(TAB_PAGES.workfiles)
const ProjectListsPage = lazy(TAB_PAGES.lists)
const ProjectReviewsPage = lazy(TAB_PAGES.reviews)
const ProjectReportsPage = lazy(() => import('@pages/ReportsPage/ProjectReportsPage'))
const SchedulerSplashscreen = lazy(() => import('../BookingsPage/SchedulerSplashscreen'))

// what an addon page AYON reserves shows without its addon (or with an older addon)
const OWNED_PAGE_FALLBACKS = new Map<string, React.ComponentType<{ projectName: string }>>([
  ['scheduler', SchedulerSplashscreen],
  // an older reports addon has only the legacy page
  ['reports', ProjectReportsPage],
])

const ProjectContextInfo = () => {
  /**
   * Show a project context in a dialog
   * this is for development only
   */
  const context = useAppSelector((state) => state.context)
  const project = useAppSelector((state) => state.project)
  const [tab, setTab] = useState<'context' | 'project'>('context')
  return (
    <>
      <Toolbar style={{ marginBottom: 8 }}>
        {(['context', 'project'] as const).map((id) => (
          <Button
            key={id}
            variant={tab === id ? 'surface' : 'text'}
            selected={tab === id}
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            style={{ textTransform: 'capitalize' }}
          >
            {id}
          </Button>
        ))}
      </Toolbar>
      <JsonViewer value={tab === 'context' ? { context } : { project }} wrap />
    </>
  )
}

const ProjectPageInner = () => {
  /**
   * This component is a wrapper for all project pages
   * It parses the url, loads the project data, dispatches the
   * project data to the store, and renders the requested page.
   */
  const { siteInfo } = useGlobalContext()
  const { uiExposureLevel = 0 } = siteInfo || {}
  const {
    projectName,
    name: loadedProjectName,
    label: projectLabel,
    isLoading,
    error,
  } = useProjectContext()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const params = useParams()
  const { addonName } = params
  let { module = '' } = params

  // if module is not in params, try to get it from the path
  // this happens for routes like /projects/:projectName/reviews/:sessionId
  if (!module) {
    const pathParts = pathname.split('/')
    if (pathParts[1] === 'projects' && pathParts[3]) {
      module = pathParts[3]
    }
  }

  // the tab's code downloads next to the project's data, not after it
  useEffect(() => {
    if (module in TAB_PAGES) TAB_PAGES[module as keyof typeof TAB_PAGES]().catch(() => {})
  }, [module])

  const dispatch = useAppDispatch()
  const { onOpenImage, onGoToFrame, onOpenViewer, onUpdateEntity } = useDetailsPanelContext()
  const { trackCurrentTab } = useProjectDefaultTab()
  const [showContextDialog, setShowContextDialog] = useState(false)

  // the project's pages and their navigation items, from one registry
  const {
    items: navItems,
    addonsData,
    addonsLoading,
    addonsIsError,
    addonsListLoading,
    hasReview,
    remotePages,
    isLoadingModules,
    addonPages,
    isLoadingContributions,
    hiddenPages,
    pinnedViews,
  } = useProjectNavigation(projectName)

  // a saved view pinned as a tab (or linked) opens with ?view=<id>
  const [searchParams] = useSearchParams()
  const openViewId = searchParams.get('view')

  useEffect(() => {
    if (!addonsLoading && !addonsIsError && addonsData) {
      dispatch(selectProject(projectName))
    } else {
      // redirect to project manager
    }
  }, [addonsLoading, addonsIsError, addonsData, projectName, dispatch])

  // the tab row belongs to the selected sidebar item (Production on an unknown path)
  const activeItem = findActiveItem(navItems, pathname) ?? navItems[0]
  // the layout that applies: the tab row's order and what it hides
  const { layout: navLayout, edit } = useNavArrangement()
  const editing = !!edit
  // while the layout is edited, its hidden tabs show too (dimmed)
  const tabEdit = useTabRowEdit(activeItem.id)
  const arranged = useMemo(
    () => arrangeTabs(activeItem.tabs, navLayout, activeItem.id, editing),
    [activeItem, navLayout, editing],
  )
  // pinned tabs get their dot and menu
  const pinnedRow = usePinnedTabRow({
    tabs: arranged,
    pinnedViews,
    projectName,
    openViewId,
    module,
  })
  // the page's own tabs, as AYON has them: the page is found there also when the layout hides
  // its tab or puts a pinned tab of it first
  const pageTabs = useMemo(() => activeItem.tabs.filter((tab) => !tab.pinnedView), [activeItem])
  const activeLink = useMemo(
    () => pageTabs.find((tab) => tab.module === module) || null,
    [pageTabs, module],
  )

  // the page's views load with the project instead of after it (the page waits for both)
  usePrefetchViews({ viewType: activeLink?.viewType, projectName })

  // a view AYON ships, open on its page: the tab the user is on
  const openBuiltIn = findBuiltInView(activeLink?.viewType, openViewId)
  const titleTabs = useMemo(
    () => (openBuiltIn ? [{ module, name: openBuiltIn.label }] : pageTabs),
    [openBuiltIn, module, pageTabs],
  )

  const title = useTitle(
    module,
    titleTabs,
    getProjectDisplayName({ name: projectName, label: projectLabel }) || 'AYON',
  )

  const tab = !!addonName ? addonsData?.find((item) => item.name === addonName)?.name : module
  const isAddon = !!addonName // Check if we're on an addon page
  // on a built-in view's tab the address its page had is kept: the next project opens that view
  const builtInTab = !isAddon && openBuiltIn?.tabId
  useEffect(() => {
    trackCurrentTab(builtInTab || (tab ?? ''), isAddon)
  }, [tab, builtInTab, isAddon, trackCurrentTab])

  // Help on a built-in view's tab is that page's article (Task progress, not the Overview)
  const links: NavLinkItem[] = useMemo(
    () => [
      ...pinnedRow.tabs,
      { node: 'spacer' },
      {
        node: <HelpButton module={builtInTab || addonName || module} />,
      },
      {
        node: (
          <Button
            icon="more_horiz"
            onClick={() => {
              setShowContextDialog(true)
            }}
            variant="text"
          />
        ),
      },
    ],
    [pinnedRow.tabs, builtInTab, addonName, module],
  )

  const getPageByModuleAndAddonData = (module: string, addonName?: string) => {
    let component: JSX.Element | null = <div>Module Not Found</div>,
      viewType = activeLink?.viewType

    const foundAddon = addonsData?.find((item) => item.name === addonName)
    const foundRemotePage = remotePages.find((item) => item.module === module)
    const foundAddonPage = addonPages.find((page) => page.id === module)

    if (module === 'overview') {
      component = <ProjectOverviewPage />
    } else if (module === 'tasks') {
      // the Task progress page is the Overview's Task progress view now: old links open it
      const query = new URLSearchParams(search)
      query.set('view', TASK_PROGRESS_VIEW.id)
      component = (
        <Navigate to={`/projects/${projectName}/${TASK_PROGRESS_VIEW.module}?${query}`} replace />
      )
    } else if (module === 'browser') {
      // the version browser is gone, its products are on the Products page: old links open it
      component = <Navigate to={`/projects/${projectName}/products${search}`} replace />
    } else if (module === 'products') {
      component = <VersionsProductsPage projectName={projectName} />
    } else if (module === 'lists') {
      component = <ProjectListsPage projectName={projectName} entityListTypes={['generic']} />
    } else if (module === 'reviews') {
      component = (
        <ProjectReviewsPage
          projectName={projectName}
          isLoadingAccess={addonsListLoading}
          hasReviewAddon={hasReview}
        />
      )
    } else if (module === 'workfiles') {
      component = <WorkfilesPage />
    } else if (foundAddon) {
      component = (
        <ProjectAddon
          addonName={addonName}
          addonVersion={foundAddon.version}
          sidebar={foundAddon.settings.sidebar}
          addonTitle={foundAddon.title}
        />
      )
    } else if (foundRemotePage) {
      viewType = foundRemotePage.viewType
      component = (
        // this gets wrapped in ViewsProvider for addons to use views
        <main>
          <ProjectPageRemote
            Component={foundRemotePage.component}
            slicer={foundRemotePage.slicer}
            projectName={projectName}
            key={foundRemotePage.id}
            dispatch={dispatch}
            useSelector={useAppSelector}
            onOpenImage={onOpenImage}
            onGoToFrame={onGoToFrame}
            onOpenViewer={onOpenViewer}
            onUpdateEntity={onUpdateEntity}
          />
        </main>
      )
    } else if (foundAddonPage) {
      viewType = foundAddonPage.viewType
      component = (
        <main>
          <AddonProjectPage
            key={foundAddonPage.key}
            contribution={foundAddonPage}
            projectName={projectName}
          />
        </main>
      )
    } else {
      const Fallback = OWNED_PAGE_FALLBACKS.get(module)
      if (Fallback && !isHiddenOwnedPage(hiddenPages, module)) {
        component = <Fallback projectName={projectName} />
      } else {
        console.log('addon not found, redirecting to overview')
        // Fallback to versions page if no addon matches addonName
        component = null
      }
    }

    return { component, viewType }
  }

  const page = getPageByModuleAndAddonData(module, addonName)

  // loading
  // only wait for what the current page needs: built in pages don't need the addon remote
  // modules, and only addon pages need the project addons list.
  // A refetch of the same project (isLoading includes isFetching) keeps the page mounted.
  const isBuiltInModule = !addonName && PROJECT_BUILT_IN_MODULES.includes(module)
  const isLoadingProject = isLoading && loadedProjectName !== projectName
  const loadingAll =
    !projectName ||
    isLoadingProject ||
    (!!addonName && addonsLoading) ||
    (!isBuiltInModule && (isLoadingModules || isLoadingContributions))

  // if we aren't loading anymore and there hasn't been a valid page component for a while, redirect to overview
  useEffect(() => {
    let timeoutId: any
    if (!loadingAll && !page.component) {
      timeoutId = setTimeout(() => {
        navigate(`/projects/${projectName}/overview`)
      }, 5000)
    }

    return () => clearTimeout(timeoutId)
  }, [loadingAll, page.component, navigate, projectName])

  useEffect(() => {
    if (loadingAll || !error) return
    const timeoutId = setTimeout(() => {
      navigate('/dashboard/tasks', { replace: true })
    }, 1500)

    return () => clearTimeout(timeoutId)
  }, [loadingAll, error, navigate])

  if (loadingAll) {
    return <PageSkeleton tabs />
  }

  // error
  if (error) {
    return <div className="page">Project Not Found, Redirecting...</div>
  }

  if (uiExposureLevel >= 500) {
    return <GuestUserPageLocked />
  }

  return (
    <ProjectContextProvider projectName={projectName}>
      <DocumentTitle title={title} />
      <Dialog
        header="Project Context"
        isOpen={showContextDialog}
        onClose={() => setShowContextDialog(false)}
        size="lg"
        style={{ overflow: 'hidden', width: 800 }}
      >
        {showContextDialog && <ProjectContextInfo />}
      </Dialog>
      <AppNavLinks links={links} currentModule={module} projectName={projectName} edit={tabEdit} />
      <ProjectPageProviders
        projectName={projectName}
        page={module}
        wrapViews={(children) => (
          <>
            <ViewPinsProvider value={pinnedViews.viewPins}>
              <PageViews
                projectName={projectName}
                viewType={page.viewType}
                // views open by link only where views can be pinned: otherwise the page as
                // before. A view AYON ships opens for everyone
                openViewId={
                  pinnedViews.pinsFrom(page.viewType) || findBuiltInView(page.viewType, openViewId)
                    ? openViewId
                    : null
                }
                fallbackPath={pathname}
              >
                {children}
              </PageViews>
            </ViewPinsProvider>
            {pinnedRow.menu}
          </>
        )}
      >
        {module !== 'overview' && (
          <ProjectNewEntityHost showButton={false} enableShortcuts={false} />
        )}
        <Suspense fallback={<PageSkeleton />}>{page.component}</Suspense>
      </ProjectPageProviders>
    </ProjectContextProvider>
  )
}

const ProjectPage = () => {
  const { projectName } = useParams()

  // umm... projectName is required
  if (!projectName) return <Navigate to="/" />

  return (
    <ProjectPageContexts projectName={projectName}>
      <ProjectPageInner />
    </ProjectPageContexts>
  )
}

export default ProjectPage
