// this is a wrapper around the DetailsPanel
// we do this so that focused changes do not re-render the entire page

import { useSlicerContext } from '@shared/containers/Slicer/context/slicer'
import useFocusedEntities from '@hooks/useFocused'
import { useAppDispatch, useAppSelector } from '@state/store'
import { openViewer } from '@state/viewer'
// shared
import {
  LazyDetailsPanel as DetailsPanel,
  LazyDetailsPanelSlideOut as DetailsPanelSlideOut,
} from '@shared/containers/DetailsPanel/LazyDetailsPanel'
import { useGetUsersAssigneeQuery, useGetProjectsInfoQuery, ProjectModel } from '@shared/api'
import { EntityListsContextBoundary } from '@pages/ProjectListsPage/context'
import {
  setFocusedVersions,
  setSelectedVersions,
  setFocusedProducts,
  setFocusedTasks,
  setFocusedWorkfiles,
  setFocusedRepresentations,
  setFocusedType,
} from '@state/context'

const BrowserDetailsPanel = () => {
  const projectName = useAppSelector((state) => state.project.name) as unknown as string

  const dispatch = useAppDispatch()
  const { onRowSelectionChange } = useSlicerContext()
  const handleOpenViewer = (args: any) => dispatch(openViewer(args))

  const { data: projectsInfo = {} } = useGetProjectsInfoQuery({ projects: [projectName] })
  const projectInfo = projectsInfo[projectName]

  // if entityType is representation, entityType stays as versions because we use a slide out
  const { entities, entityType, subTypes } = useFocusedEntities(projectName)

  const { data: users = [] } = useGetUsersAssigneeQuery({ names: undefined, projectName })

  const updateFocusedVersion = (versionId: string) => {
    // set selected product
    dispatch(setFocusedVersions([versionId]))
    dispatch(setSelectedVersions({}))
  }

  const handleDetailsPanelClose = () => {
    // Clear selection and focus based on the current entity type
    if (entityType === 'folder') {
      // the store follows the slicer
      onRowSelectionChange({})
    } else if (entityType === 'product') {
      dispatch(setFocusedProducts({ ids: [], subTypes: [] }))
    } else if (entityType === 'task') {
      dispatch(setFocusedTasks({ ids: [], names: [], subTypes: [] }))
    } else if (entityType === 'version') {
      dispatch(setFocusedVersions([]))
      dispatch(setSelectedVersions({}))
    } else if (entityType === 'workfile') {
      dispatch(setFocusedWorkfiles([]))
    } else if (entityType === 'representation') {
      dispatch(setFocusedRepresentations({}))
    }
    setFocusedType({ type: null })
  }

  return (
    <EntityListsContextBoundary projectName={projectName}>
      {(entityListsContext) => (
        <>
          <DetailsPanel
            isOpen={!!entities.length}
            entitySubTypes={subTypes}
            entityType={entityType}
            entities={entities}
            projectsInfo={projectsInfo as Record<string, ProjectModel>}
            projectNames={[projectName]}
            tagsOptions={projectInfo?.tags || []}
            projectUsers={users}
            activeProjectUsers={users}
            style={{ boxShadow: 'none' }}
            scope="project"
            entityListsContext={entityListsContext}
            onOpenViewer={handleOpenViewer}
            onEntityFocus={updateFocusedVersion}
            onClose={handleDetailsPanelClose}
          />
          <DetailsPanelSlideOut
            entityListsContext={entityListsContext}
            projectsInfo={projectsInfo as Record<string, ProjectModel>}
            scope="project"
          />
        </>
      )}
    </EntityListsContextBoundary>
  )
}

export default BrowserDetailsPanel
