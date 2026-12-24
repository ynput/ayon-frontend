import { FC } from 'react'
import styled from 'styled-components'
import { UserImage } from '@shared/components/UserImage/UserImage'
import type { EntityComment } from '@shared/api'
import { getFuzzyDate } from '@shared/containers/Feed/components/ActivityDateHelpers'
import { WidgetBaseProps } from './CellWidget'
import { lazyComponent } from '@shared/util/lazyComponent'

// the markdown renderer loads with the first comment shown, until then the text shows as it is
const CommentBody = lazyComponent<{ body: string }>(
  () => import('./CommentsWidgetBody').then((m) => m.CommentBody),
  ({ body }) => <div className="body">{body}</div>,
)

const CommentsList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0;
  width: 100%;
  max-height: 100%;
  overflow: hidden;
`

const CommentRow = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
  line-height: 18px;

  .author {
    flex-shrink: 0;
    display: inline-flex;
  }

  /* preserve the comment's own line breaks (collapsing them makes feedback unreadable) */
  .body {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .body p,
  .body ul,
  .body ol,
  .body h1,
  .body h2,
  .body h3,
  .body h4,
  .body h5,
  .body h6 {
    margin: 0;
    font-size: 1em;
  }

  .body h1,
  .body h2,
  .body h3,
  .body h4,
  .body h5,
  .body h6 {
    font-weight: 700;
  }

  .body ul,
  .body ol {
    padding-left: 1.2em;
  }

  .body ul.contains-task-list,
  .body .task-list-item {
    padding-left: 0;
    list-style: none;
  }

  .body code {
    background-color: var(--md-sys-color-surface-container-high);
    border-radius: var(--border-radius-m);
    padding: 0 2px;
    font-size: 0.85em;
  }
`

const commentTooltip = (comment: EntityComment) => {
  const date = comment.createdAt ? getFuzzyDate(new Date(comment.createdAt)) : ''
  return [comment.author, date].filter(Boolean).join(' • ')
}

export interface CommentsWidgetProps extends WidgetBaseProps {
  value?: EntityComment[]
}

export const CommentsWidget: FC<CommentsWidgetProps> = ({ value }) => {
  const comments = value || []
  if (!comments.length) return null

  return (
    <CommentsList className="comments-list">
      {comments.map((comment) => (
        <CommentRow key={comment.activityId}>
          <span className="author" data-tooltip={commentTooltip(comment)} data-tooltip-delay={0}>
            <UserImage name={comment.author || ''} size={18} />
          </span>
          <CommentBody body={comment.body} />
        </CommentRow>
      ))}
    </CommentsList>
  )
}
