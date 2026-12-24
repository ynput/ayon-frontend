import { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '@state/store'
import { openViewer } from '@state/viewer'
import { Button, Dialog, Toolbar } from '@ynput/ayon-react-components'
import DocumentTitle from '@components/DocumentTitle/DocumentTitle'
import useTitle from '@hooks/useTitle'
import LoadingPage from '../LoadingPage'

import { selectProject, setOpenProject } from '@state/project'
import { useGetProjectAddonsQuery } from '@shared/api'
import { getProjectDisplayName } from '@shared/util'
import AppNavLinks, { NavLinkItem } from '@containers/header/AppNavLinks'
import { RemotePageBundleDot } from '@/remote/RemotePageBundleDot'
import { useRemoteBundle } from '@/remote/useRemoteBundle'
import type { RemotePageBundle } from '@/remote/useRemoteBundle'
import { SlicerProvider } from '@shared/containers/Slicer'
import { usePrefetchViews, useViewsContext, useViewUpdateHelper } from '@shared/containers/Views'
import { EntityListsProvider } from '@pages/ProjectListsPage/context'
import { Navigate } from 'react-router-dom'
import NewListFromContext from '@pages/ProjectListsPage/components/NewListDialog/NewListFromContext'
import {
  EntityUpdatesProvider,
  ProjectFoldersContextProvider,
  RemoteAddonProject,
  useDetailsPanelContext,
  useGlobalContext,
  useProjectContext,
} from '@shared/context'
import { VersionUploadProvider, UploadVersionDialog, JsonViewer } from '@shared/components'
import { productSelected } from '@state/context'
import { useGetBundleAddon } from '@shared/hooks'
import HelpButton from '@components/HelpButton/HelpButton.tsx'
import { useLoadRemotePages } from '@/remote/useLoadRemotePages'
import { useContributions } from '@ynput/ayon-addon'
import type { Contribution } from '@ynput/ayon-addon'
import { contributionTags, useHiddenContributions } from '@ynput/ayon-addon/host'
import { useAddonPages } from '@/remote/AddonPagesHelpers'
import { AddonProjectPage } from '@/remote/AddonPages'
import { useProjectDefaultTab } from '@hooks/useProjectDefaultTab'
import GuestUserPageLocked from '@components/GuestUserPageLocked'
import { ProjectContextProvider } from '@shared/context'
import { WithViews } from '@/hoc/WithViews'
import { ProjectPageRemote } from '@shared/components'
import {
  DetailsPanelEntityProvider,
  ProjectDataProvider,
} from '@shared/containers/ProjectTreeTable'
import { NewEntityProvider } from '@shared/containers/NewEntity'
import { useEntityListsContext } from '@pages/ProjectListsPage/context'
import { SimpleTableRow } from '@shared/containers/SimpleTable'
import { OnAddToList, OnOpenViewer, type SlicerViewSettings } from '@shared/containers/Slicer'
import type { ViewSettings } from '@shared/containers/Views/context'
import type { UpdateViewSettingsFn } from '@shared/containers/Views/utils/viewUpdateHelper'
import { useSessionStorage } from '@shared/hooks/useSessionStorage'
import { ProjectNewEntityHost } from './ProjectNewEntityHost'

const BROWSER_FLAG = 'enable-legacy-version-browser'

// modules rendered by this repo, they don't need to wait for addon remote modules to load
const BUILT_IN_MODULES = [
  'overview',
  'tasks',
  'browser',
  'products',
  'lists',
  'reviews',
  'workfiles',
]

// Tabs AYON always shows for an addon: its project.page with this id (or its legacy remote) fills
// the tab and sets who sees it; without one the tab shows the Fallback
interface AddonPageConfig {
  name: string
  module: string
  viewType?: string
  addon: string
  Fallback: React.ComponentType<{ projectName: string }>
}

// each tab's page loads when it is opened
const TAB_PAGES = {
  overview: () => import('../ProjectOverviewPage'),
  products: () => import('../VersionsProductsPage'),
  tasks: () => import('../TasksProgressPage'),
  lists: () => import('../ProjectListsPage'),
  reviews: () => import('@pages/ProjectListsPage/ProjectReviewsPage'),
  workfiles: () => import('../WorkfilesPage'),
}
const VersionsProductsPage = lazy(TAB_PAGES.products)
const ProjectOverviewPage = lazy(TAB_PAGES.overview)
const ProjectAddon = lazy(() => import('../ProjectAddon'))
const WorkfilesPage = lazy(TAB_PAGES.workfiles)
const TasksProgressPage = lazy(TAB_PAGES.tasks)
const ProjectListsPage = lazy(TAB_PAGES.lists)
const ProjectReviewsPage = lazy(TAB_PAGES.reviews)
const ProjectReportsPage = lazy(() => import('@pages/ReportsPage/ProjectReportsPage'))
const SchedulerSplashscreen = lazy(() => import('../BookingsPage/SchedulerSplashscreen'))
const BrowserPage = lazy(() => import('@pages/BrowserPage'))

const ADDON_PAGES: AddonPageConfig[] = [
  {
    name: 'Schedule',
    module: 'scheduler',
    viewType: 'scheduler',
    addon: 'planner',
    Fallback: SchedulerSplashscreen,
  },
  {
    name: 'Reports',
    module: 'reports',
    viewType: 'reports',
    addon: 'reports',
    // an older reports addon has only the legacy page
    Fallback: ProjectReportsPage,
  },
]

// A tab AYON shows for an addon whose page the user's exposure level hides: no tab, no Fallback
const isHiddenOwnedPage = (hiddenPages: Contribution<'project.page'>[], module: string) =>
  hiddenPages.some((page) =>
    ADDON_PAGES.some(
      (owned) => owned.module === module && page.id === module && owned.addon === page.addon.name,
    ),
  )

const OWNED_PAGES = ADDON_PAGES.map(({ module, viewType, addon }) => ({
  id: module,
  viewType,
  addon,
}))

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

const SlicerWithViews = ({
  children,
  page,
  projectName,
  onAddToList,
  onOpenViewer,
}: {
  children: React.ReactNode
  page: string
  projectName: string
  onAddToList?: OnAddToList
  onOpenViewer?: OnOpenViewer
}) => {
  const { viewType, viewSettings, isLoadingViews } = useViewsContext()
  const { updateViewSettings } = useViewUpdateHelper()
  // a page without views (classic addon pages) keeps the slicer's sort and filter for the session
  const [localSettings, setLocalSettings] = useSessionStorage<SlicerViewSettings>(
    `slicer-settings-${projectName}-${page}`,
    {},
  )
  const updateLocalSettings = useCallback<UpdateViewSettingsFn>(
    async (changed) => setLocalSettings((settings) => ({ ...settings, ...changed })),
    [setLocalSettings],
  )

  return (
    <SlicerProvider
      page={page}
      projectName={projectName}
      viewSettings={viewType ? viewSettings : (localSettings as ViewSettings)}
      isLoadingViews={isLoadingViews}
      updateViewSettings={viewType ? updateViewSettings : updateLocalSettings}
      onOpenViewer={onOpenViewer}
      onAddToList={onAddToList}
    >
      {children}
    </SlicerProvider>
  )
}

const ProjectSlicerWithViews = ({
  children,
  page,
  projectName,
}: {
  children: React.ReactNode
  page: string
  projectName: string
}) => {
  const { buildReviewContextMenu } = useEntityListsContext()
  const dispatch = useAppDispatch()

  const onOpenViewer = useCallback<OnOpenViewer>(
    (row, currentProjectName) => {
      const isTask = row.data?.entityType === 'task'
      dispatch(
        openViewer({
          projectName: currentProjectName,
          quickView: true,
          ...(isTask ? { taskId: row.id } : { folderId: row.id }),
        }),
      )
    },
    [dispatch],
  )

  const onAddToList = useMemo<OnAddToList>(
    () => (row: SimpleTableRow, selectedRows: string[]) => {
      const entityType = row.data?.entityType === 'task' ? 'task' : 'folder'
      const selectedEntities = selectedRows.map((entityId) => ({ entityId, entityType }))
      return buildReviewContextMenu(entityType, selectedEntities)
    },
    [buildReviewContextMenu],
  )

  return (
    <SlicerWithViews
      page={page}
      projectName={projectName}
      onAddToList={onAddToList}
      onOpenViewer={onOpenViewer}
    >
      {children}
    </SlicerWithViews>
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
  // null in the generated type, a default value only covers undefined
  const frontendFlags = siteInfo?.frontendFlags ?? []
  const {
    projectName,
    name: loadedProjectName,
    label: projectLabel,
    isLoading,
    error,
  } = useProjectContext()
  const isManager = useAppSelector((state) => state.user.data.isManager)
  const isAdmin = useAppSelector((state) => state.user.data.isAdmin)
  const navigate = useNavigate()
  const { pathname } = useLocation()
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

  // addons in the bundle the user's addon modules come from (production, staging or dev)
  const { getBundleAddonVersion, isLoading: addonsListLoading } = useGetBundleAddon()

  const {
    data: addonsData = [],
    isLoading: addonsLoading,
    isError: addonsIsError,
  } = useGetProjectAddonsQuery(
    { getVersion: getBundleAddonVersion },
    { skip: !projectName || addonsListLoading },
  )
  const hasReview = !!getBundleAddonVersion('review')

  useEffect(() => {
    if (!addonsLoading && !addonsIsError && addonsData) {
      dispatch(selectProject(projectName))
    } else {
      // redirect to project manager
    }
  }, [addonsLoading, addonsIsError, addonsData, projectName, dispatch])

  // permanent addon pages that show a fallback when not loaded
  // const permanentAddons: Fallbacks<ModuleData> = new Map([['review', ReviewAddon]])

  // remote modules don't depend on the project, so load them alongside it
  const { remotePages, isLoading: isLoadingModules } = useLoadRemotePages({
    // fallbacks: permanentAddons,
    moduleKey: 'Project',
    skip: !projectName,
  }) as {
    remotePages: (RemoteAddonProject & { remoteBundle?: RemotePageBundle })[]
    isLoading: boolean
  }

  // built in tabs that render addon remote modules are marked like remote pages
  const { getAddonBundle } = useRemoteBundle()

  // pages addons contribute to the project.page slot; built-in and legacy pages win on an id clash
  const { contributions: pageContributions, isLoading: isLoadingContributions } =
    useContributions('project.page')
  const addonPages = useAddonPages(
    pageContributions,
    [
      ...BUILT_IN_MODULES,
      ...ADDON_PAGES.map((p) => p.module),
      ...remotePages.map((p) => p.module),
      ...addonsData.map((a) => a.name),
    ],
    [...ADDON_PAGES.map((p) => p.viewType), ...remotePages.map((p) => p.viewType)],
    OWNED_PAGES,
  )
  // the addon pages the user's exposure level hides (minExposureLevel, access)
  const hiddenPages = useHiddenContributions('project.page')
  const ownedTabs = useMemo(
    () => ADDON_PAGES.filter((owned) => !isHiddenOwnedPage(hiddenPages, owned.module)),
    [hiddenPages],
  )

  // get remote project module pages
  const links: NavLinkItem[] = useMemo(
    () => [
      {
        name: 'Overview',
        path: `/projects/${projectName}/overview`,
        module: 'overview',
        viewType: 'overview',
        uriSync: true,
      },
      {
        name: 'Task progress',
        path: `/projects/${projectName}/tasks`,
        module: 'tasks',
        viewType: 'taskProgress',
        uriSync: true,
      },
      {
        name: 'Browser',
        path: `/projects/${projectName}/browser`,
        module: 'browser',
        uriSync: true,
        deprecated: true,
        enabled: frontendFlags.includes(BROWSER_FLAG),
      },
      {
        name: 'Products',
        path: `/projects/${projectName}/products`,
        module: 'products',
        viewType: 'versions',
        uriSync: true,
      },
      {
        name: 'Lists',
        path: `/projects/${projectName}/lists`,
        module: 'lists',
        viewType: 'lists',
      },
      {
        name: 'Review',
        path: `/projects/${projectName}/reviews`,
        module: 'reviews',
        viewType: 'reviews',
        startContent: <RemotePageBundleDot bundle={getAddonBundle('review')} />,
      },
      ...ownedTabs.map(({ name, module: addonModule, viewType, addon }) => {
        const page = addonPages.find((p) => p.id === addonModule)
        return {
          name,
          path: `/projects/${projectName}/${addonModule}`,
          module: addonModule,
          viewType,
          startContent: (
            <RemotePageBundleDot
              bundle={
                remotePages.find((remote) => remote.module === addonModule)?.remoteBundle ??
                getAddonBundle(addon)
              }
            />
          ),
          // the slot inspector's tags on the tab, as for other addon pages: the page itself has none
          ...(page && contributionTags(page)),
        }
      }),
      {
        name: 'Workfiles',
        path: `/projects/${projectName}/workfiles`,
        module: 'workfiles',
        viewType: 'workfiles',
        uriSync: true,
      },
      ...remotePages
        .filter((remote) => !ADDON_PAGES.some((p) => p.module === remote.module))
        .map((remote) => ({
          name: remote.name || remote.module,
          module: remote.module,
          path: `/projects/${projectName}/${remote.module}`,
          viewType: remote.viewType,
          startContent: <RemotePageBundleDot bundle={remote.remoteBundle} />,
        })),
      ...addonPages
        .filter((page) => !OWNED_PAGES.some((p) => p.id === page.id))
        .map((page) => ({
          name: page.title,
          module: page.id,
          path: `/projects/${projectName}/${page.id}`,
          viewType: page.viewType,
          startContent: <RemotePageBundleDot bundle={getAddonBundle(page.addon.name)} />,
          // the slot inspector's tags on the tab, while it is on
          ...contributionTags(page),
        })),
      ...addonsData
        .filter((addon) => {
          if (addon.settings.admin && !isAdmin) return false
          if (addon.settings.manager && !isManager) return false
          return true
        })
        .map((addon) => ({
          name: addon.title,
          path: `/projects/${projectName}/addon/${addon.name}`,
          module: addon.name,
        })),
      { node: 'spacer' },
      {
        node: <HelpButton module={addonName || module} />,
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
    [addonsData, projectName, remotePages, addonPages, ownedTabs, module, getAddonBundle],
  )

  const activeLink = useMemo(() => {
    return links.find((link) => link.module === module) || null
  }, [links, module])

  // the page's views load with the project instead of after it (the page waits for both)
  usePrefetchViews({ viewType: activeLink?.viewType, projectName })

  const title = useTitle(
    module,
    links,
    getProjectDisplayName({ name: projectName, label: projectLabel }) || 'AYON',
  )

  const tab = !!addonName ? addonsData?.find((item) => item.name === addonName)?.name : module
  const isAddon = !!addonName // Check if we're on an addon page
  useEffect(() => {
    trackCurrentTab(tab ?? '', isAddon)
  }, [tab, isAddon, trackCurrentTab])

  const getPageByModuleAndAddonData = (module: string, addonName?: string) => {
    let component: JSX.Element | null = <div>Module Not Found</div>,
      viewType = activeLink?.viewType

    const foundAddon = addonsData?.find((item) => item.name === addonName)
    const foundRemotePage = remotePages.find((item) => item.module === module)
    const foundAddonPage = addonPages.find((page) => page.id === module)

    if (module === 'overview') {
      component = <ProjectOverviewPage />
    } else if (module === 'tasks') {
      component = <TasksProgressPage />
    } else if (module === 'browser') {
      if (!frontendFlags.includes(BROWSER_FLAG)) {
        component = <Navigate to={`/projects/${projectName}/overview`} />
      }
      component = <BrowserPage projectName={projectName} />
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
      const addonPage = ADDON_PAGES.find((p) => p.module === module)
      if (addonPage && !isHiddenOwnedPage(hiddenPages, module)) {
        component = <addonPage.Fallback projectName={projectName} />
      } else {
        console.log('addon not found, redirecting to overview')
        // Fallback to versions page if no addon matches addonName
        component = null
      }
    }

    return { component, viewType }
  }

  const page = getPageByModuleAndAddonData(module, addonName)

  const handleNewVersionUploaded = (productId: string, versionId: string) => {
    // focus the new version in the versions
    dispatch(productSelected({ products: [productId], versions: [versionId] }))
  }

  // loading
  // only wait for what the current page needs: built in pages don't need the addon remote
  // modules, and only addon pages need the project addons list.
  // A refetch of the same project (isLoading includes isFetching) keeps the page mounted.
  const isBuiltInModule = !addonName && BUILT_IN_MODULES.includes(module)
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
    return <LoadingPage />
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
      <AppNavLinks links={links} currentModule={module} projectName={projectName} />
      <VersionUploadProvider
        projectName={projectName}
        dispatch={dispatch}
        onVersionCreated={handleNewVersionUploaded}
      >
        <EntityListsProvider projectName={projectName}>
          <DetailsPanelEntityProvider>
            <WithViews viewType={page.viewType} projectName={projectName}>
              <EntityUpdatesProvider projectNames={[projectName]}>
                <ProjectSlicerWithViews page={module} projectName={projectName}>
                  <NewEntityProvider>
                    {module !== 'overview' && (
                      <ProjectNewEntityHost showButton={false} enableShortcuts={false} />
                    )}
                    <Suspense fallback={<LoadingPage />}>{page.component}</Suspense>
                  </NewEntityProvider>
                </ProjectSlicerWithViews>
              </EntityUpdatesProvider>
            </WithViews>
          </DetailsPanelEntityProvider>
          <NewListFromContext />
        </EntityListsProvider>
        <UploadVersionDialog />
      </VersionUploadProvider>
    </ProjectContextProvider>
  )
}

const ProjectPage = () => {
  const { projectName } = useParams()
  const dispatch = useAppDispatch()

  useEffect(() => {
    dispatch(setOpenProject(projectName))
    return () => {
      dispatch(setOpenProject(null))
    }
  }, [projectName, dispatch])

  // umm... projectName is required
  if (!projectName) return <Navigate to="/" />

  return (
    <ProjectContextProvider projectName={projectName}>
      <ProjectFoldersContextProvider projectName={projectName}>
        <ProjectDataProvider projectName={projectName}>
          <ProjectPageInner />
        </ProjectDataProvider>
      </ProjectFoldersContextProvider>
    </ProjectContextProvider>
  )
}

export default ProjectPage
