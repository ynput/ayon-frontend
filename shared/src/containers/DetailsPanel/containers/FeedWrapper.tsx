import { FC, ReactNode } from 'react'

import { Feed } from '@shared/containers/Feed/Feed'
import ActivityReferenceTooltip from '@shared/containers/Feed/components/ActivityReferenceTooltip/ActivityReferenceTooltip'
import { FeedProvider } from '@shared/containers/Feed/context/feed'
import type { Status, QueryFilter } from '@shared/api'
import { useDetailsPanelContext, type FeedFilter } from '@shared/context'

interface FeedWrapperProps {
  /** the tab header's title; no header without it (the floating panel has no tabs) */
  title?: string
  entities: any[]
  activeUsers: any[]
  projectInfo: any
  projectName: string
  entityType: string
  thumbnailHash?: string // thumbnailHash from entity
  disabled: boolean
  readOnly: boolean
  isSlideOut?: boolean
  statuses: Status[]
  scope: string
  entityListId?: string
  annotations?: any
  removeAnnotation?: (id: string) => void
  exportAnnotationComposite?: (id: string) => Promise<Blob | null>
  noCommentInput?: boolean
  // the feed's filter, kept by the caller
  feedFilter?: FeedFilter
  setFeedFilter?: (filter: FeedFilter) => void
  // rendered inside the feed's context, next to the feed
  children?: ReactNode
}

// forwards any props
const FeedWrapper: FC<FeedWrapperProps> = ({
  scope = 'dashboard',
  entities,
  entityType,
  thumbnailHash,
  projectName,
  projectInfo,
  annotations,
  removeAnnotation,
  exportAnnotationComposite,
  children,
  ...props
}) => {
  const annotationsProps = { annotations, removeAnnotation, exportAnnotationComposite }

  const { user } = useDetailsPanelContext()

  const userName = user.name || ''
  const userFullName = user.attrib?.fullName || ''

  return (
    <FeedProvider
      {...{
        scope,
        entities,
        projectName,
        entityType,
        projectInfo,
        userName,
        userFullName,
      }}
      {...annotationsProps}
      {...props}
    >
      <Feed {...props} statuses={props.statuses} />
      <ActivityReferenceTooltip />
      {children}
    </FeedProvider>
  )
}

export default FeedWrapper
