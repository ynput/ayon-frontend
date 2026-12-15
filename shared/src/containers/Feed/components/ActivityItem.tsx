import React from 'react'
import ActivityComment from './ActivityComment/ActivityComment'
import ActivityFieldChange from './ActivityFieldChange/ActivityFieldChange'
import ActivityAssigneeChange from './ActivityAssigneeChange/ActivityAssigneeChange'
import ActivityVersions from './ActivityVersions/ActivityVersions'
import ActivityGroup from './ActivityGroup/ActivityGroup'
import { Status } from '../../ProjectTreeTable/types/project'
import ActivityVersionReview from './ActivityVersionReview/ActivityVersionReview'

interface ActivityItemProps {
  activity: {
    activityType: string
    items?: any[]
    [key: string]: any
    authorName: string
  }
  fromGroup?: boolean
  // undefined = origin version frameStart not known
  annotationFrameStart?: number | null
  projectInfo: Record<string, any>
  createdAts?: string[]
  editProps?: Record<string, any>
  filter: any
  readOnly: boolean
  statuses: Status[]
  projectName: string
  entityType: string
  isSlideOut?: boolean
  onReferenceClick?: (arg: any) => void
  onFileExpand?: (arg: any) => void
  showOrigin?: boolean
  isHighlighted?: boolean
  onCheckChange?: (e: React.ChangeEvent<HTMLInputElement>, activity: any) => void
  onDelete?: (activityId: string, entityId: string, refs: any) => Promise<void>
  onUpdate?: (value: any, files: any, refs?: any, data?: any) => Promise<void>
  onDuplicate?: (activity: any) => void
  isGuest?: boolean
}

const ActivityItem: React.FC<ActivityItemProps> = ({
  activity,
  fromGroup,
  annotationFrameStart,
  projectInfo,
  createdAts,
  editProps,
  filter,
  readOnly,
  statuses,
  isSlideOut,
  isGuest,
  ...props
}) => {
  switch (activity.activityType) {
    case 'comment':
      return (
        // @ts-expect-error
        <ActivityComment
          {...{
            activity,
            annotationFrameStart,
            projectInfo,
            editProps,
            readOnly,
            statuses,
            isSlideOut,
          }}
          {...props}
        />
      )
    case 'status.change':
    case 'attrib.change':
    case 'tags.change':
    case 'subtype.change':
      return <ActivityFieldChange activity={activity} projectInfo={projectInfo} {...props} />
    case 'assignee.add':
      return <ActivityAssigneeChange activity={activity} {...props} isAdding />
    case 'assignee.remove':
      return <ActivityAssigneeChange activity={activity} {...props} />
    case 'version.publish':
      return (
        <ActivityVersions {...{ activity, projectInfo, filter, statuses, readOnly }} {...props} />
      )
    case 'version.review':
      return <ActivityVersionReview activity={activity} isGuest={isGuest} {...props} />
    case 'group':
      // fromGroup prevents infinite recursion
      return (
        !fromGroup && (
          <ActivityGroup
            editProps={editProps}
            activities={activity.items || []}
            projectInfo={projectInfo}
            readOnly={readOnly}
            {...props}
          />
        )
      )
    default:
      return null
  }
}

export default ActivityItem
