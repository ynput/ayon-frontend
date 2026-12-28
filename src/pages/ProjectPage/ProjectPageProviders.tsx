// The providers around every project page: ProjectPage's tabs and addon routes (project.route of
// @ynput/ayon-addon), which have no tabs or header. Apart from ProjectPage, so a route doesn't load
// the project page's tabs.
import { useCallback, useEffect, useMemo } from 'react'
import { useAppDispatch } from '@state/store'
import { openViewer } from '@state/viewer'
import { setOpenProject } from '@state/project'
import { productSelected } from '@state/context'
import { SlicerProvider } from '@shared/containers/Slicer'
import type { OnAddToList, OnOpenViewer } from '@shared/containers/Slicer'
import { useViewsContext, useViewUpdateHelper } from '@shared/containers/Views'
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
  const { viewSettings, isLoadingViews } = useViewsContext()
  const { updateViewSettings } = useViewUpdateHelper()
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
      viewSettings={viewSettings}
      isLoadingViews={isLoadingViews}
      updateViewSettings={updateViewSettings}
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
  viewType,
  children,
}: {
  projectName: string
  // the slicer's selection is kept per page
  page: string
  viewType?: string
  children: React.ReactNode
}) => {
  const dispatch = useAppDispatch()

  const handleNewVersionUploaded = (productId: string, versionId: string) => {
    // focus the new version in the versions
    dispatch(productSelected({ products: [productId], versions: [versionId] }))
  }

  return (
    <VersionUploadProvider
      projectName={projectName}
      dispatch={dispatch}
      onVersionCreated={handleNewVersionUploaded}
    >
      <EntityListsProvider projectName={projectName}>
        <DetailsPanelEntityProvider>
          <WithViews viewType={viewType} projectName={projectName}>
            <EntityUpdatesProvider projectNames={[projectName]}>
              <ProjectSlicerWithViews page={page} projectName={projectName}>
                <NewEntityProvider>{children}</NewEntityProvider>
              </ProjectSlicerWithViews>
            </EntityUpdatesProvider>
          </WithViews>
        </DetailsPanelEntityProvider>
        <NewListFromContext />
      </EntityListsProvider>
      <UploadVersionDialog />
    </VersionUploadProvider>
  )
}
