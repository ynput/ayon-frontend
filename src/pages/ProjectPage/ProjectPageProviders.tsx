// The providers around every project page: ProjectPage's tabs and addon routes (project.route of
// @ynput/ayon-addon), which have no tabs or header. Apart from ProjectPage, so a route doesn't load
// the project page's tabs.
import { useCallback, useEffect, useMemo } from 'react'
import { useAppDispatch } from '@state/store'
import { openViewer } from '@state/viewer'
import { setOpenProject } from '@state/project'
import { productSelected } from '@state/context'
import { SlicerProvider } from '@shared/containers/Slicer'
import type { OnAddToList, OnOpenViewer, SlicerViewSettings } from '@shared/containers/Slicer'
import { useViewsContext, useViewUpdateHelper } from '@shared/containers/Views'
import type { ViewSettings } from '@shared/containers/Views/context'
import type { UpdateViewSettingsFn } from '@shared/containers/Views/utils/viewUpdateHelper'
import { useSessionStorage } from '@shared/hooks/useSessionStorage'
import { EntityListsProvider, useEntityListsContext } from '@pages/ProjectListsPage/context'
import NewListFromContext from '@pages/ProjectListsPage/components/NewListDialog/NewListFromContext'
import {
  EntityUpdatesProvider,
  ProjectContextProvider,
  ProjectFoldersContextProvider,
} from '@shared/context'
import { VersionUploadProvider, UploadVersionDialog } from '@shared/components'
import {
  DetailsPanelEntityProvider,
  ProjectDataProvider,
} from '@shared/containers/ProjectTreeTable'
import { NewEntityProvider } from '@shared/containers/NewEntity'
import { SimpleTableRow } from '@shared/containers/SimpleTable'
import { WithViews } from '@/hoc/WithViews'

const ProjectSlicerWithViews = ({
  children,
  page,
  projectName,
}: {
  children: React.ReactNode
  page: string
  projectName: string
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

/** The project, its folders and data: what the page waits for. Marks the project as open. */
export const ProjectPageContexts = ({
  projectName,
  children,
}: {
  projectName: string
  children: React.ReactNode
}) => {
  const dispatch = useAppDispatch()

  useEffect(() => {
    dispatch(setOpenProject(projectName))
    return () => {
      dispatch(setOpenProject(null))
    }
  }, [projectName, dispatch])

  return (
    <ProjectContextProvider projectName={projectName}>
      <ProjectFoldersContextProvider projectName={projectName}>
        <ProjectDataProvider projectName={projectName}>{children}</ProjectDataProvider>
      </ProjectFoldersContextProvider>
    </ProjectContextProvider>
  )
}

/** Everything a page of the project uses around it: uploads, lists, views, slicer, new entities. */
export const ProjectPageProviders = ({
  projectName,
  page,
  wrapViews,
  children,
}: {
  projectName: string
  // the slicer's selection is kept per page
  page: string
  // Project tabs support pinned views. Full-page addon routes have no tab row.
  wrapViews?: (children: React.ReactNode) => React.ReactNode
  children: React.ReactNode
}) => {
  const dispatch = useAppDispatch()

  const handleNewVersionUploaded = (productId: string, versionId: string) => {
    // focus the new version in the versions
    dispatch(productSelected({ products: [productId], versions: [versionId] }))
  }

  const content = (
    <EntityUpdatesProvider projectNames={[projectName]}>
      <ProjectSlicerWithViews page={page} projectName={projectName}>
        <NewEntityProvider>{children}</NewEntityProvider>
      </ProjectSlicerWithViews>
    </EntityUpdatesProvider>
  )

  return (
    <VersionUploadProvider
      projectName={projectName}
      dispatch={dispatch}
      onVersionCreated={handleNewVersionUploaded}
    >
      <EntityListsProvider projectName={projectName}>
        <DetailsPanelEntityProvider>
          {wrapViews ? (
            wrapViews(content)
          ) : (
            <WithViews projectName={projectName}>{content}</WithViews>
          )}
        </DetailsPanelEntityProvider>
        <NewListFromContext />
      </EntityListsProvider>
      <UploadVersionDialog />
    </VersionUploadProvider>
  )
}
