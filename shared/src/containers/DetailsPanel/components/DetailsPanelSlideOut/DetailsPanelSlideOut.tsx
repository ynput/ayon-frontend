import * as Styled from './DetailsPanelSlideOut.styled'
import { useGetUsersAssigneeQuery } from '@shared/api'
import { DetailsPanel } from '../../DetailsPanel'
import { useDetailsPanelContext } from '@shared/context'
import type { ProjectModel } from '@shared/api'
import type { DetailsPanelEntityListsContext } from '../DetailsPanelMoreMenu/types'

export type DetailsPanelSlideOutProps = {
  projectsInfo: Record<string, ProjectModel>
  scope: string
  // the page's lists, for "Add to list" and "Review"
  entityListsContext?: DetailsPanelEntityListsContext
}

export const DetailsPanelSlideOut = ({
  projectsInfo,
  scope,
  entityListsContext,
}: DetailsPanelSlideOutProps) => {
  const { slideOut, onOpenViewer } = useDetailsPanelContext()
  const { entityType, entityId, projectName } = slideOut || {}
  const isSlideOutOpen = !!entityType && !!entityId && !!projectName

  const { data: users } = useGetUsersAssigneeQuery({ projectName }, { skip: !projectName })

  const projectInfo = projectsInfo[projectName || ''] || {}
  const { tags = [] } = projectInfo

  const { closeSlideOut } = useDetailsPanelContext()
  const handleClose = () => closeSlideOut()
  const handleOpenViewer = (args: any) => onOpenViewer?.(args)

  if (!isSlideOutOpen) return null
  return (
    <Styled.SlideOut>
      <DetailsPanel
        isOpen
        entityType={entityType}
        entitySubTypes={[]}
        entities={[{ id: entityId, projectName }]}
        projectsInfo={{ [projectName]: projectInfo }}
        projectNames={[projectName]}
        tagsOptions={tags}
        projectUsers={users}
        activeProjectUsers={users}
        isSlideOut
        scope={scope}
        entityListsContext={entityListsContext}
        onClose={handleClose}
        onOpenViewer={handleOpenViewer}
      />
    </Styled.SlideOut>
  )
}
