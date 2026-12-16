import { ReactNode } from 'react'
import {
  detailsPanelEntityTypes,
  useGetEntitiesDetailsPanelQuery,
  useGetProjectsInfoQuery,
} from '@shared/api'
import type { DetailsPanelEntityType } from '@shared/api'
import type { FeedFilter } from '@shared/context'
import FeedWrapper from './containers/FeedWrapper'
import getAllProjectStatuses from './helpers/getAllProjectsStatuses'

export type EntityFeedProps = {
  projectName: string
  entityType: DetailsPanelEntityType
  entityIds: string[]
  // the filter bar's filter, kept by the caller; the feed keeps its own without it
  feedFilter?: FeedFilter
  setFeedFilter?: (filter: FeedFilter) => void
  // a feed to look at: no comment box and no editing
  readOnly?: boolean
  // rendered inside the feed's context (useFeedContext), after the feed
  children?: ReactNode
}

// The activity feed of entities, with its filter bar, as in the details panel, for addons
// that show a feed of their own (an export preview).
export const EntityFeed = ({
  projectName,
  entityType,
  entityIds,
  feedFilter,
  setFeedFilter,
  readOnly = false,
  children,
}: EntityFeedProps) => {
  const { data: projectsInfo = {} } = useGetProjectsInfoQuery({ projects: [projectName] })
  const { data: entities = [] } = useGetEntitiesDetailsPanelQuery(
    { entityType, entities: entityIds.map((id) => ({ id, projectName })) },
    { skip: !entityIds.length || !detailsPanelEntityTypes.includes(entityType) },
  )

  return (
    <FeedWrapper
      scope="entityFeed"
      projectName={projectName}
      entityType={entityType}
      entities={entities}
      projectInfo={projectsInfo[projectName] || {}}
      statuses={getAllProjectStatuses(projectsInfo)}
      activeUsers={[]}
      disabled={readOnly}
      readOnly={readOnly}
      noCommentInput={readOnly}
      feedFilter={feedFilter}
      setFeedFilter={setFeedFilter}
    >
      {children}
    </FeedWrapper>
  )
}
