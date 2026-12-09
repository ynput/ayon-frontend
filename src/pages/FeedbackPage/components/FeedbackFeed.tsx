import { useMemo, useRef, KeyboardEvent } from 'react'
import clsx from 'clsx'
import { InView } from 'react-intersection-observer'
import { FeedProvider } from '@shared/containers/Feed/context/feed'
import ActivityComment from '@shared/containers/Feed/components/ActivityComment/ActivityComment'
import { useDetailsPanelContext } from '@shared/context'
import { getEntityTypeIcon } from '@shared/util'
import type { FeedbackComment } from '@/services/feedback/getFeedbackComments'
import {
  getCommentPath,
  getEntityRuns,
  groupComments,
  type FeedbackGroupBy,
} from '../feedbackHelpers'
import * as Styled from './FeedbackFeed.styled'

const FEEDBACK_COMMENT_ID_PREFIX = 'feedback-comment-'

interface EntityRunProps {
  comments: FeedbackComment[]
  projectInfo: any
  showProject: boolean
  thumbnailHash: string
  selectedId: string | null
  onSelect: (id: string) => void
}

// one feed provider per run: the comments are shown as the entity feed shows them, read only.
// Replies, reactions and edits happen in the details panel.
const EntityRun = ({
  comments,
  projectInfo,
  showProject,
  thumbnailHash,
  selectedId,
  onSelect,
}: EntityRunProps) => {
  const { user } = useDetailsPanelContext()
  const [first] = comments
  const { projectName, entityType, entityId } = first

  return (
    <FeedProvider
      projectName={projectName}
      entityType={entityType}
      entities={[]}
      projectInfo={projectInfo}
      scope="feedback"
      userName={user?.name ?? ''}
      userFullName={user?.attrib?.fullName ?? ''}
    >
      <Styled.Run>
        <Styled.EntityHeader>
          <Styled.EntityThumbnail
            projectName={projectName}
            entityType={entityType}
            entityId={entityId}
            thumbnailHash={thumbnailHash}
            icon={getEntityTypeIcon(entityType)}
            showBorder={false}
          />
          <span className="path">{getCommentPath(first).join(' / ')}</span>
          {showProject && <span className="project">{projectName}</span>}
        </Styled.EntityHeader>
        {comments.map((comment) => (
          <Styled.Comment
            key={comment.activityId}
            id={FEEDBACK_COMMENT_ID_PREFIX + comment.activityId}
            className={clsx({ selected: comment.activityId === selectedId })}
            onClick={() => onSelect(comment.activityId)}
          >
            <ActivityComment
              activity={comment}
              projectInfo={projectInfo}
              projectName={projectName}
              entityType={entityType}
              statuses={projectInfo?.statuses ?? []}
              readOnly
            />
          </Styled.Comment>
        ))}
      </Styled.Run>
    </FeedProvider>
  )
}

interface FeedbackFeedProps {
  comments: FeedbackComment[]
  groupBy: FeedbackGroupBy
  selectedId: string | null
  onSelect: (id: string | null) => void
  onOpenViewer: (comment: FeedbackComment) => void
  projectsInfo: Record<string, any>
  showProject: boolean
  thumbnailHash: string
  hasNextPage: boolean
  isFetchingNextPage: boolean
  fetchNextPage: () => void
}

const FeedbackFeed = ({
  comments,
  groupBy,
  selectedId,
  onSelect,
  onOpenViewer,
  projectsInfo,
  showProject,
  thumbnailHash,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
}: FeedbackFeedProps) => {
  const listRef = useRef<HTMLDivElement>(null)
  const groups = useMemo(() => groupComments(comments, groupBy), [comments, groupBy])
  // the order on screen, which grouping changes
  const ordered = useMemo(() => groups.flatMap((g) => g.comments), [groups])

  const selectAt = (index: number) => {
    const comment = ordered[index]
    if (!comment) return
    onSelect(comment.activityId)
    listRef.current
      ?.querySelector(`#${FEEDBACK_COMMENT_ID_PREFIX}${comment.activityId}`)
      ?.scrollIntoView({ block: 'nearest' })
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // typing in the comments' own inputs must not move the selection
    if ((e.target as HTMLElement).closest('input, textarea, [contenteditable="true"]')) return
    const index = ordered.findIndex((c) => c.activityId === selectedId)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      selectAt(e.key === 'ArrowDown' ? index + 1 : Math.max(index - 1, 0))
    } else if (e.key === ' ' && index >= 0) {
      e.preventDefault()
      onOpenViewer(ordered[index])
    } else if (e.key === 'Escape' && selectedId) {
      onSelect(null)
    }
  }

  return (
    <Styled.List ref={listRef} tabIndex={0} onKeyDown={handleKeyDown} aria-label="Comments">
      {groups.map((group) => (
        <Styled.Run key={group.key || 'all'}>
          {groupBy !== 'none' && groupBy !== 'entity' && (
            <Styled.GroupHeader>
              <span>{group.label}</span>
              <span className="count">{group.comments.length}</span>
            </Styled.GroupHeader>
          )}
          {getEntityRuns(group.comments).map((run) => (
            <EntityRun
              key={run[0].activityId}
              comments={run}
              projectInfo={projectsInfo[run[0].projectName]}
              showProject={showProject}
              thumbnailHash={thumbnailHash}
              selectedId={selectedId}
              onSelect={onSelect}
            />
          ))}
        </Styled.Run>
      ))}
      {hasNextPage && (
        <InView
          onChange={(inView) => inView && !isFetchingNextPage && fetchNextPage()}
          rootMargin="0px 0px 500px 0px"
          root={listRef.current}
        >
          <Styled.LoadMore onClick={() => !isFetchingNextPage && fetchNextPage()}>
            {isFetchingNextPage ? 'Loading more...' : 'Load more'}
          </Styled.LoadMore>
        </InView>
      )}
    </Styled.List>
  )
}

export default FeedbackFeed
