import ActivityReferenceTooltip from './components/ActivityReferenceTooltip'
import FileUploadPreview from './components/FileUploadPreview'
import ActivityComment from './components/ActivityComment/ActivityComment'
import ActivityDate from './components/ActivityDate'
export * from './Feed'

export * from './components/FileUploadPreview'
export * from './components/ActivityCategorySelect'
export * from './context/feed'
export type { FeedScope } from './helpers/feedScopes'

export { ActivityReferenceTooltip, FileUploadPreview, ActivityComment, ActivityDate }
export { feedFilterToClientFilters, clientFiltersToFeedFilter } from './helpers/feedFilterAdapter'
export { buildBackendFilter, buildBackendFilterObject } from './helpers/buildBackendFilter'

export {
  codeTag,
  inputTag,
  blockquoteTag,
} from './components/ActivityComment/ActivityMarkdownComponents'
export {
  default as remarkLiteralDirectives,
  COMMENT_DIRECTIVES,
} from './components/ActivityComment/remarkLiteralDirectives'

export * from './hooks/useTableKeyboardNavigation'

export type SavedAnnotationMetadata = {
  id: string
  composite: string
  transparent: string
  range: number[]
  activityId?: string
}
