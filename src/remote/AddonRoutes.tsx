import { useEffect, useMemo } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { ContributionView } from '@ynput/ayon-addon'
import type { Contribution } from '@ynput/ayon-addon'
import { useAppDispatch, useAppSelector } from '@state/store'
import { selectProject } from '@state/project'
import { useProjectContext } from '@shared/context'
import { useProjectPageSlotContext } from '@shared/components/AddonLayout/pageSlotContext'
import { StudioPageSelectionProvider } from '@shared/components/AddonLayout/StudioPageLayout'
import LoadingPage from '@pages/LoadingPage'
import GuestUserPageLocked from '@components/GuestUserPageLocked'
import { WithViews } from '@/hoc/WithViews'
import { ProjectPageContexts, ProjectPageProviders } from '@pages/ProjectPage/ProjectPageProviders'
import { ProjectNewEntityHost } from '@pages/ProjectPage/ProjectNewEntityHost'
import { useStudioPageSelection } from './AddonPagesHelpers'

// Full-page routes contributed through the project.route and studio.route slots (@ynput/ayon-addon):
// the contribution is the page's only content (HideOnAddonRoute hides the header). Around it are the
// providers of the project page or the dashboard, without their tabs, toolbars or views menu.

const ProjectRouteView = ({
  contribution,
  projectName,
}: {
  contribution: Contribution<'project.route'>
  projectName: string
}) => {
  // project, slicer selection and folders, from ProjectPageProviders
  const context = useProjectPageSlotContext(projectName)
  return (
    <ContributionView contribution={contribution} context={context} loading={<LoadingPage />} />
  )
}

const ProjectRoute = ({
  contribution,
  projectName,
}: {
  contribution: Contribution<'project.route'>
  projectName: string
}) => {
  const { name: loadedProjectName, isLoading, error } = useProjectContext()
  const dispatch = useAppDispatch()

  useEffect(() => {
    dispatch(selectProject(projectName))
  }, [projectName, dispatch])

  // a refetch of the same project keeps the route mounted. A project the user can't read (a guest
  // in a review session) is no reason to leave: the route gets no `project`, its server decides
  if (isLoading && loadedProjectName !== projectName && !error) return <LoadingPage />

  return (
    <ProjectPageProviders
      projectName={projectName}
      page={`${contribution.slot}:${contribution.key}`}
    >
      <ProjectNewEntityHost showButton={false} enableShortcuts={false} />
      <ProjectRouteView contribution={contribution} projectName={projectName} />
    </ProjectPageProviders>
  )
}

export const AddonProjectRoute = ({
  contribution,
}: {
  contribution: Contribution<'project.route'>
}) => {
  const { projectName } = useParams()
  if (!projectName) return <Navigate to="/" />

  return (
    <ProjectPageContexts projectName={projectName}>
      <ProjectRoute contribution={contribution} projectName={projectName} />
    </ProjectPageContexts>
  )
}

export const AddonStudioRoute = ({
  contribution,
}: {
  contribution: Contribution<'studio.route'>
}) => {
  const isGuest = useAppSelector((state) => state.user.data.isGuest)
  // each route keeps its own project selection, for its ProjectList
  const { selectedProjects, studioPage } = useStudioPageSelection(
    `dashboard/route/${contribution.id}/selectedProjects`,
  )
  const context = useMemo(() => ({ selectedProjects }), [selectedProjects])

  // as the dashboard
  if (isGuest) return <GuestUserPageLocked />

  return (
    <WithViews>
      <StudioPageSelectionProvider value={studioPage}>
        <ContributionView contribution={contribution} context={context} loading={<LoadingPage />} />
      </StudioPageSelectionProvider>
    </WithViews>
  )
}
