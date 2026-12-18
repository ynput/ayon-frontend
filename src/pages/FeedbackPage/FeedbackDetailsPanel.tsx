import { DetailsPanel, DetailsPanelSlideOut } from '@shared/containers'
import { useGetUsersAssigneeQuery } from '@shared/api'
import { useAppDispatch } from '@state/store'
import { openViewer } from '@state/viewer'
import { productSelected } from '@state/context'
import { UploadVersionDialog, VersionUploadProvider } from '@shared/components'
import { ProjectContextProvider } from '@shared/context'
import { EntityListsContextBoundary } from '@pages/ProjectListsPage/context'
import type { FeedbackComment } from '@/services/feedback/getFeedbackComments'

interface FeedbackDetailsPanelProps {
  comment?: FeedbackComment
  projectsInfo: Record<string, any>
  onClose: () => void
}

// the entity of the selected comment, which can be in any of the listed projects
const FeedbackDetailsPanel = ({ comment, projectsInfo, onClose }: FeedbackDetailsPanelProps) => {
  const dispatch = useAppDispatch()
  const { projectName = '', entityType, entityId = '', origin } = comment || {}

  const { data: users = [] } = useGetUsersAssigneeQuery({ projectName }, { skip: !projectName })

  return (
    <EntityListsContextBoundary projectName={projectName}>
      {(entityListsContext) => (
        <ProjectContextProvider key={projectName} projectName={projectName}>
          <VersionUploadProvider
            projectName={projectName}
            dispatch={dispatch}
            onVersionCreated={(productId: string, versionId: string) =>
              dispatch(productSelected({ products: [productId], versions: [versionId] }))
            }
          >
            <DetailsPanel
              isOpen={!!comment}
              entities={[{ id: entityId, projectName }]}
              tagsOptions={projectsInfo[projectName]?.tags || []}
              projectUsers={users}
              activeProjectUsers={users}
              disabledProjectUsers={[]}
              projectsInfo={projectsInfo}
              projectNames={projectName ? [projectName] : []}
              onClose={onClose}
              entityType={
                entityType as 'folder' | 'task' | 'version' | 'representation' | undefined
              }
              entitySubTypes={origin?.subtype ? [origin.subtype] : undefined}
              scope="feedback"
              entityListsContext={entityListsContext}
              style={{ boxShadow: 'none', borderRadius: 4, overflow: 'hidden' }}
              onOpenViewer={(args) => dispatch(openViewer(args))}
            />
            <DetailsPanelSlideOut projectsInfo={projectsInfo} scope="feedback" />
            <UploadVersionDialog />
          </VersionUploadProvider>
        </ProjectContextProvider>
      )}
    </EntityListsContextBoundary>
  )
}

export default FeedbackDetailsPanel
