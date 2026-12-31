// this is a wrapper around the DetailsPanel
// we do this so that focused changes do not re-render the entire page

import { useAppDispatch, useAppSelector } from '@state/store'
import { useTaskProgressViewSettings } from '@shared/containers'
import {
  LazyDetailsPanel as DetailsPanel,
  LazyDetailsPanelSlideOut as DetailsPanelSlideOut,
} from '@shared/containers/DetailsPanel/LazyDetailsPanel'
import { useGetUsersAssigneeQuery } from '@shared/api'
import { $Any } from '@types'
import { openViewer } from '@state/viewer'
import { useScopedDetailsPanel } from '@shared/context'
import useGoToEntity from '@hooks/useGoToEntity'
import { useSlicerContext } from '@shared/containers/Slicer'
import { selectProgress } from '@state/progress'
import { EntityListsContextBoundary } from '@pages/ProjectListsPage/context'
import { useDetailsPanelEntityContext } from '@shared/containers/ProjectTreeTable'

type TaskProgressDetailsPanelProps = {
  projectInfo: $Any
  projectName: string
}

const TaskProgressDetailsPanel = ({ projectInfo, projectName }: TaskProgressDetailsPanelProps) => {
  const selected = useAppSelector((state) => state.progress.selected)
  const dispatch = useAppDispatch()
  const handleOpenViewer = (args: any) => dispatch(openViewer(args))
  const { setOpen, isOpen } = useScopedDetailsPanel('progress')
  const { selectedEntity, clearSelectedEntity } = useDetailsPanelEntityContext()
  const { onUpdateFilters: setQueryFilters } = useTaskProgressViewSettings()

  const projectsInfo = { [projectName]: projectInfo }

  const entities = selectedEntity
    ? [{ id: selectedEntity.entityId, projectName }]
    : selected.ids.map((id) => ({ id, projectName }))

  const { data: users = [] } = useGetUsersAssigneeQuery({ names: undefined, projectName })

  //   slicer context
  const slicer = useSlicerContext()

  const { getGoToEntityData } = useGoToEntity()

  const handleUriOpen = (entity: any, source: 'uri' | 'url') => {
    // Get the data needed to navigate to this entity
    const data = getGoToEntityData(entity.id, entity.entityType, {
      folder: entity.folder?.id,
    })

    // Only reset filters
    if (source === 'uri') {
      setQueryFilters({})
    }

    // Expand folders in slicer
    slicer.onExpandedChange(data.expandedFolders)
    slicer.onRowSelectionChange(data.selectedFolders)

    // Select the entity
    dispatch(selectProgress({ ids: [data.entityId], type: data.entityType as 'task' | 'folder' }))
    setOpen(true)
  }

  return (
    <EntityListsContextBoundary projectName={projectName}>
      {(entityListsContext) => (
        <>
          {/* @ts-ignore */}
          <DetailsPanel
            // entitySubTypes={subTypes}
            isOpen={(isOpen || !!selectedEntity) && !!entities.length}
            entityType={selectedEntity?.entityType || selected.type}
            entities={entities as any}
            projectsInfo={projectsInfo}
            projectNames={[projectName] as any}
            tagsOptions={projectInfo.tags || []}
            projectUsers={users}
            activeProjectUsers={users}
            style={{ boxShadow: 'none' }}
            scope="progress"
            entityListsContext={entityListsContext}
            onClose={() => {
              clearSelectedEntity()
              setOpen(false)
            }}
            onOpenViewer={handleOpenViewer}
            onUriOpen={handleUriOpen}
          />
          <DetailsPanelSlideOut
            entityListsContext={entityListsContext}
            projectsInfo={projectsInfo}
            scope="progress"
          />
        </>
      )}
    </EntityListsContextBoundary>
  )
}

export default TaskProgressDetailsPanel
