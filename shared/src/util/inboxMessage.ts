import { isToday, isValid } from 'date-fns'
import RemoveMarkdown from 'remove-markdown'
import { VersionReviewFeedback } from '../containers/Feed/components/CommentInput/types'
import { formatDateTime, formatTime } from './formatDate'
import { getFuzzyDate } from './getFuzzyDate'

// How a message of the inbox reads in a row: its icon, label, text and date.

/** What these need of an inbox message (the `inbox` query's nodes have it) */
export interface InboxMessageLike {
  isRead?: boolean
  author?: { name?: string; attrib?: unknown } | null
  body?: string
  activityType?: string
  activityData?: unknown
}

type InboxTypeLook = { icon: string; label?: string; color?: string }

const TYPES: Record<string, InboxTypeLook> = {
  comment: { icon: 'chat', label: 'Comment' },
  'version.publish': { icon: 'layers', label: 'Version published' },
  'version.review': { icon: 'forum', label: 'Review' },
  'assignee.add': { icon: 'person_add', label: 'Assigned' },
  'assignee.remove': { icon: 'person_remove', label: 'Unassigned' },
  'assignee.reassign': { icon: 'swap_horiz', label: 'Reassigned' },
  reviewable: { icon: 'play_circle', label: 'Reviewable uploaded' },
}

// several messages in one row
const TYPES_MULTIPLE: Record<string, Partial<InboxTypeLook>> = {
  comment: { icon: 'forum', label: 'Comments' },
  'version.publish': { icon: 'layers', label: 'Versions published' },
  'version.review': { icon: 'forum', label: 'Reviews' },
  'assignee.add': { icon: 'group_add', label: 'Assigned' },
  'assignee.remove': { icon: 'group_remove', label: 'Unassigned' },
  'assignee.reassign': { icon: 'swap_horiz', label: 'Reassigned' },
  reviewable: { label: 'Versions published' },
}

const REVIEWS: Record<string, InboxTypeLook> = {
  [VersionReviewFeedback.APPROVE]: {
    icon: 'task_alt',
    label: 'Approved',
    color: 'var(--md-sys-color-tertiary)',
  },
  [VersionReviewFeedback.REQUEST_CHANGES]: {
    icon: 'refresh',
    label: 'Changes requested',
    color: 'var(--md-sys-color-error)',
  },
}

/** Icon, label and colour of a row with these messages. */
export const getInboxType = (
  type: string | undefined,
  messages: InboxMessageLike[] = [],
  isMultiple?: boolean,
): { icon: string; label?: string; color: string } => {
  if (!type || !messages.length) return { icon: 'notifications', color: 'inherit' }

  const feedback = (messages[0].activityData as { feedback?: string } | undefined)?.feedback
  const review = type === 'version.review' ? REVIEWS[feedback ?? ''] : undefined
  const look = isMultiple ? TYPES_MULTIPLE[type] : review ?? TYPES[type]
  return { icon: '', ...look, color: review?.color ?? 'inherit' }
}

const MAX_COMMENT = 75

/** The first unread message as text: "Author: message" */
export const getInboxBody = (messages: InboxMessageLike[] = []): string => {
  const message = messages.find(({ isRead }) => !isRead)
  if (!message) return ''

  const { fullName } = (message.author?.attrib ?? {}) as { fullName?: string }
  const author = fullName || message.author?.name
  const body = RemoveMarkdown(message.body || '')
  const isLong = message.activityType === 'comment' && body.length > MAX_COMMENT
  return `${author}: ${isLong ? `${body.slice(0, MAX_COMMENT)}...` : body}`
}

/** `timeOnly`: under a day divider, which already says the day */
export const getInboxDate = (date?: string, { timeOnly = false } = {}): string => {
  const dateObj = new Date(date || '')
  if (!isValid(dateObj)) return ''
  if (isToday(dateObj)) return getFuzzyDate(dateObj)
  return timeOnly ? formatTime(dateObj) : formatDateTime(dateObj)
}
