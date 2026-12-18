import { addDays, subDays } from 'date-fns'
import { fromDateString, toDateString } from '@ynput/ayon-react-components'
import type { QueryFilter } from '@shared/api'
import { buildBackendFilterObject } from '@shared/containers/Feed/helpers/buildBackendFilter'
import type { FeedbackComment } from '@/services/feedback/getFeedbackComments'

export type FeedbackWindow = 'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom'
export type FeedbackGroupBy = 'none' | 'entity' | 'category' | 'author' | 'project'
export type FeedbackViewMode = 'feed' | 'table'
// days, `YYYY-MM-DD` in local time, first to last
export type FeedbackRange = { from: string; to: string }

export const DEFAULT_WINDOW: FeedbackWindow = 'yesterday'

// the named windows beside the calendar; days picked in it make a custom window
export const WINDOW_PRESETS: { value: FeedbackWindow; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Since yesterday' },
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'Last 30 days' },
  { value: 'all', label: 'Any time' },
]

export const GROUP_BY_OPTIONS: { value: FeedbackGroupBy; label: string; studioOnly?: boolean }[] = [
  { value: 'none', label: 'No grouping' },
  { value: 'entity', label: 'Group by entity' },
  { value: 'category', label: 'Group by category' },
  { value: 'author', label: 'Group by author' },
  { value: 'project', label: 'Group by project', studioOnly: true },
]

const PRESET_DAYS: Partial<Record<FeedbackWindow, number>> = {
  today: 0,
  yesterday: 1,
  week: 6,
  month: 29,
}

// the window's days: a preset counts back from today, a custom window is the days picked
export const getWindowRange = (
  window: FeedbackWindow,
  range: FeedbackRange | null | undefined,
  now = new Date(),
): FeedbackRange | null => {
  if (window === 'custom') return range ?? null
  const days = PRESET_DAYS[window]
  if (days === undefined) return null
  return { from: toDateString(subDays(now, days)), to: toDateString(now) }
}

// from the first day's midnight; a custom window also ends at the midnight after its last day,
// a preset runs to now
export const getWindowBounds = (window: FeedbackWindow, range: FeedbackRange | null) => {
  const from = fromDateString(range?.from)
  const to = fromDateString(range?.to)
  return {
    start: from ? from.toISOString() : null,
    end: window === 'custom' && to ? addDays(to, 1).toISOString() : null,
  }
}

export const formatRange = (range: FeedbackRange | null) => {
  const from = fromDateString(range?.from)
  const to = fromDateString(range?.to)
  if (!from || !to) return ''
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).formatRange(from, to)
}

// the window before or after, as many days long
export const shiftRange = (range: FeedbackRange, step: 1 | -1): FeedbackRange => {
  const from = fromDateString(range.from)!
  const to = fromDateString(range.to)!
  const days = Math.round((to.getTime() - from.getTime()) / 864e5) + 1
  return {
    from: toDateString(addDays(from, step * days)),
    to: toDateString(addDays(to, step * days)),
  }
}

// the filter bar's conditions plus the window, as the activities QueryFilter
export const buildFeedbackFilter = (
  uiFilter: QueryFilter | undefined,
  { start, end }: { start: string | null; end: string | null },
): string | undefined => {
  const conditions: QueryFilter['conditions'] = []
  const ui = buildBackendFilterObject(uiFilter)
  if (ui) conditions.push(ui)
  if (start) conditions.push({ key: 'created_at', operator: 'gte', value: start })
  if (end) conditions.push({ key: 'created_at', operator: 'lt', value: end })
  return conditions.length ? JSON.stringify({ operator: 'and', conditions }) : undefined
}

// the selected values of a slicer selection, or null when nothing is selected (no filter)
export const getSelectedIds = (selection: Record<string, boolean>): string[] | null => {
  const ids = Object.keys(selection).filter((id) => id && selection[id])
  return ids.length ? ids : null
}

export const getCommentPath = (comment: FeedbackComment): string[] =>
  [...(comment.parents || []), comment.origin]
    .filter((item): item is NonNullable<typeof item> => !!item)
    .map((item) => item.label || item.name)

export const getAuthorLabel = (comment: FeedbackComment) =>
  comment.authorFullName || comment.authorName || 'Unknown'

export const getCategoryName = (comment: FeedbackComment): string | null =>
  comment.activityData?.category || null

type CommentGroup = { key: string; label: string; comments: FeedbackComment[] }

const getGroup = (comment: FeedbackComment, groupBy: FeedbackGroupBy) => {
  switch (groupBy) {
    case 'entity':
      return { key: comment.entityId, label: getCommentPath(comment).join(' / ') }
    case 'category': {
      const category = getCategoryName(comment)
      return { key: category ?? '', label: category ?? 'No category' }
    }
    case 'author':
      return { key: comment.authorName ?? '', label: getAuthorLabel(comment) }
    case 'project':
      return { key: comment.projectName, label: comment.projectName }
    default:
      return { key: '', label: '' }
  }
}

// groups in the order of their newest comment, comments keep their order inside a group
export const groupComments = (
  comments: FeedbackComment[],
  groupBy: FeedbackGroupBy,
): CommentGroup[] => {
  const groups = new Map<string, CommentGroup>()
  for (const comment of comments) {
    const { key, label } = getGroup(comment, groupBy)
    if (!groups.has(key)) groups.set(key, { key, label, comments: [] })
    groups.get(key)!.comments.push(comment)
  }
  return [...groups.values()]
}

// runs of consecutive comments on one entity share its header in the feed
export const getEntityRuns = (comments: FeedbackComment[]): FeedbackComment[][] =>
  comments.reduce<FeedbackComment[][]>((runs, comment) => {
    const last = runs[runs.length - 1]
    if (last && last[0].entityId === comment.entityId) last.push(comment)
    else runs.push([comment])
    return runs
  }, [])

// what the viewer opens for a comment: its version, task or folder
export const getViewerArgs = (comment: FeedbackComment) => {
  const { projectName, entityType, entityId } = comment
  if (entityType === 'version') {
    const productId = comment.parents?.find((p) => p.type === 'product')?.id
    return productId ? { projectName, productId, versionIds: [entityId] } : null
  }
  if (entityType === 'task') return { projectName, taskId: entityId }
  if (entityType === 'folder') return { projectName, folderId: entityId }
  return null
}
