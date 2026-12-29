import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { v4 as uuid } from 'uuid'
import ActivityItem from './components/ActivityItem'
import CommentInput from './components/CommentInput/CommentInput'
import { VersionReviewFeedback, type CommentDuplicate } from './components/CommentInput/types'
import * as Styled from './Feed.styled'
import useCommentMutations, { Activity, type CommentTarget } from './hooks/useCommentMutations'
import useTransformActivities from './hooks/useTransformActivities'
import { InView } from 'react-intersection-observer'
import useSaveScrollPos from './hooks/useSaveScrollPos'
import useScrollOnInputOpen from './hooks/useScrollOnInputOpen'
import { getLoadingPlaceholders } from './feedHelpers'
import { Icon } from '@ynput/ayon-react-components'
import clsx from 'clsx'
import useScrollToHighlighted from './hooks/useScrollToHighlighted'
import { isFilePreviewable } from './components/FileUploadPreview/FileUploadPreviewHelpers'
import EmptyPlaceholder from '@shared/components/EmptyPlaceholder'
import { FEED_NEW_COMMENT, useFeedContext } from './context/feed'
import { Status } from '../ProjectTreeTable/types/project'
import { useDetailsPanelContext, getActivityFrameLink, type FeedFrameLink } from '@shared/context'
import { useGetEntityListQuery, useGetMyProjectPermissionsQuery } from '@shared/api'
import type { DetailsPanelEntityType } from '@shared/api'
import mergeAnnotationAttachments from './helpers/mergeAnnotationAttachments'
import type { SavedAnnotationMetadata } from './index'
import FeedSearchFilter from './components/FeedSearchFilter'
import { FeedHeaderItems } from './components/FeedHeaderItems'
import { FeedQuickFilters } from './components/FeedQuickFilters'
import { hasQuickFilter, toggleQuickFilter } from './helpers/quickFilters'
import { PanelTabHeader, PanelTabs, type PanelTab } from '@shared/components/PanelTabs'
import { useLastVersionReview } from './hooks/useLastVersionReview'
import { isValid } from 'date-fns'
import { formatDateTime } from '@shared/util/formatDate'
import { UserImage } from '@shared/components/UserImage/UserImage'
import * as CreationStyled from './components/ActivityAssigneeChange/ActivityAssigneeChange.styled'
import { useOriginFrameStarts } from './hooks/useOriginFrameStarts'
import type { FeedScope } from './helpers/feedScopes'

export type { CommentTarget }

// number of activities to get
export const activitiesLast = 30

const SCOPE_TABS: (PanelTab & { id: FeedScope })[] = [
  { id: 'version', label: 'Version', icon: 'layers' },
  { id: 'product', label: 'Product', icon: 'inventory_2' },
  { id: 'folder', label: 'Folder: every version in the shot', icon: 'folder' },
  { id: 'task', label: 'Task: the task and its versions', icon: 'task_alt' },
]

export type FeedProps = {
  /** a details panel tab header with this title above the search bar */
  title?: string
  /**
   * tabs instead of the title, for the activity of the versions, their product, folder or task.
   * The provider's entities must be versions, with their `product`, `folder` and `task`
   */
  scopeTabs?: boolean
  /** opens with the Comments filter on; the user can switch it off */
  commentsOnlyByDefault?: boolean
  disabled?: boolean
  readOnly: boolean
  statuses: Status[]
  entityListId?: string | undefined
  isSlideOut?: boolean
  versionReview?: boolean
  // keep drafts of new comments in local storage
  saveCommentDrafts?: boolean
  /** no box to write a comment, for a feed that is only looked at */
  noCommentInput?: boolean
  /**
   * where a new comment goes, when not on the feed's entities: e.g. a product's feed shows its
   * versions' activity, and a comment goes on the product (which the feed's entities include)
   */
  commentTarget?: CommentTarget
}

export const Feed = ({
  title,
  scopeTabs = false,
  commentsOnlyByDefault = false,
  disabled: disabledProp,
  readOnly,
  statuses = [],
  entityListId,
  isSlideOut,
  versionReview = false,
  saveCommentDrafts = true,
  noCommentInput = false,
  commentTarget,
}: FeedProps) => {
  const {
    projectName,
    entities,
    entityType,
    editingId,
    projectInfo,
    setEditingId,
    userName,
    activitiesData,
    isLoadingNew,
    isLoadingNextPage,
    loadNextPage,
    hasNextPage,
    users,
    categories,
    checklistCount,
    feedFilter,
    setFeedFilter,
    isGuest,
    searchText,
    setSearchText,
    feedScope,
    setFeedScope,
    availableScopes,
    scopeCommentTarget,
  } = useFeedContext()

  // a guest comments on versions only
  const disabled = disabledProp || (isGuest && feedScope !== 'version')

  const {
    openSlideOut,
    highlightedActivities,
    setHighlightedActivities,
    onOpenImage,
    setFeedAnnotations,
    setFeedFrameLinks,
    user,
  } = useDetailsPanelContext()

  // only when the feed opens: switching the filter off keeps it off
  useEffect(() => {
    if (commentsOnlyByDefault && !hasQuickFilter(feedFilter, 'comments'))
      setFeedFilter(toggleQuickFilter(feedFilter, 'comments'))
  }, [])

  const isVersionsFilter = feedFilter.conditions?.some(
    (c) => 'key' in c && c.key === 'versions' && c.value === true,
  )
  const hasActiveFilters = feedFilter.conditions?.some(
    (c) =>
      'key' in c &&
      ['comments', 'checklists', 'versions', 'updates'].includes(c.key) &&
      c.value === true,
  )
  const hasCommentLikeFilter = feedFilter.conditions?.some(
    (c) => 'key' in c && (c.key === 'comments' || c.key === 'checklists') && c.value === true,
  )

  const supportsReviewSession = entityType === 'version' || entityType === 'folder'
  // the open list can be any list: only a review session is "This review session" in the filter
  const { data: openList } = useGetEntityListQuery(
    { projectName, entityListId: entityListId || '', metadataOnly: true },
    { skip: !projectName || !entityListId || !supportsReviewSession },
  )
  const reviewSessionId =
    entityListId && openList?.entityListType === 'review-session' ? openList.id : undefined

  const createdFolder = entityType === 'folder' && entities.length === 1 ? entities[0] : null
  const creator = users.find((user) => user.name === createdFolder?.createdBy)

  // check activities permission for commenting
  const { data: projectPermissions, isLoading: isLoadingPermissions } =
    useGetMyProjectPermissionsQuery({ projectName }, { skip: !projectName })
  const isCommentRestricted =
    !user.data?.isManager &&
    !user.data?.isAdmin &&
    !isLoadingPermissions &&
    projectPermissions?.activities?.enabled &&
    !projectPermissions?.activities?.activities?.includes('comment')

  // hide comment input for specific filters or when restricted by permissions
  const hideCommentInput =
    noCommentInput || isCommentRestricted || (hasActiveFilters && !hasCommentLikeFilter)

  const activitiesWithMergedAnnotations = useMemo(
    () => mergeAnnotationAttachments(activitiesData),
    [activitiesData],
  )

  useEffect(() => {
    if (!activitiesWithMergedAnnotations.length) {
      setFeedAnnotations([])
    }

    const annotations = activitiesWithMergedAnnotations
      .map((activity) =>
        activity.activityData?.annotations?.map((a: SavedAnnotationMetadata) => ({
          ...a,
          activityId: activity.activityId,
        })),
      )
      .filter(Boolean)
      .flat()

    setFeedAnnotations(annotations)
  }, [activitiesWithMergedAnnotations])

  // collect the comments linked to frames, e.g. for markers on the host's timeline
  useEffect(() => {
    const frameLinks = activitiesData
      .map((activity) => {
        const link = getActivityFrameLink(activity)
        return link && { ...link, activityId: activity.activityId }
      })
      .filter((link): link is FeedFrameLink => !!link)

    setFeedFrameLinks(frameLinks)
  }, [activitiesData])

  const originFrameStarts = useOriginFrameStarts({
    projectName,
    entityType,
    entities,
    activities: activitiesData,
  })

  // do any transformation on activities data
  // 1. status change activities, attach status data based on projectName
  // 2. reverse the order
  // 3. is this activity from the current user?
  const transformedActivitiesData = useTransformActivities(
    // @ts-ignore
    activitiesWithMergedAnnotations,
    users,
    projectInfo,
    entityType,
    userName,
    feedFilter,
  ) as any[]

  // Filter activities by live text search (separate from feedFilter)
  const filteredActivitiesData = useMemo(() => {
    if (!searchText) return transformedActivitiesData
    const lower = searchText.toLowerCase()
    return transformedActivitiesData.filter((activity) =>
      activity.body?.toLowerCase().includes(lower),
    )
  }, [transformedActivitiesData, searchText])

  // REFS
  const feedRef = useRef(null)
  // const commentInputRef = useRef(null)

  // the activities keep a gutter for their scrollbar: the search row above takes the same
  // inset, so both end at one edge whatever width the platform gives a scrollbar
  const [scrollbarWidth, setScrollbarWidth] = useState(0)
  useEffect(() => {
    const el = feedRef.current as HTMLElement | null
    if (!el) return
    const observer = new ResizeObserver(() => setScrollbarWidth(el.offsetWidth - el.clientWidth))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // scroll by height of comment input when it opens or closes
  useScrollOnInputOpen({ feedRef, isInputOpen: editingId === FEED_NEW_COMMENT, height: 93 })

  // save scroll position of a feed
  useSaveScrollPos({
    entities,
    feedRef,
    filter: feedFilter,
    disabled: !!highlightedActivities.length,
    isLoading: isLoadingNew,
  })
  // try and scroll to highlightedActivities activity
  useScrollToHighlighted({
    feedRef,
    highlighted: highlightedActivities,
    isLoading: isLoadingNew || isLoadingNextPage,
    loadNextPage,
    hasNextPage: !!loadNextPage,
    activities: activitiesData,
  })

  // comment mutations here!
  const {
    submitComment: submitCommentMutation,
    updateComment,
    deleteComment,
    submitReview: submitReviewMutation,
    isSaving,
  } = useCommentMutations({
    projectName,
    entityType: entityType,
    entities,
    commentTarget: commentTarget ?? scopeCommentTarget,
    filter: feedFilter,
    entityListId,
  })

  // wrap submitComment to scroll to bottom
  const submitComment = useCallback(
    async (value: string, files: any[] = [], data: any = {}) => {
      await submitCommentMutation(value, files, data)
      // scroll to bottom (scrollTop 0 is bottom because of column-reverse)
      if (feedRef.current) {
        ;(feedRef.current as any).scrollTo({ top: 0 })
      }
    },
    [submitCommentMutation, feedRef],
  )

  const submitReview = useCallback(
    async (feedback: VersionReviewFeedback) => {
      await submitReviewMutation(feedback)
    },
    [submitReviewMutation],
  )

  // When a checkbox is clicked, update the body to add/remove "x" in [ ] markdown
  // Then update comment with new body
  const handleCommentChecked = (e: React.ChangeEvent<HTMLInputElement>, activity: Activity) => {
    const target = e?.target
    if (!target || !activity) return console.log('no target or activity')

    // the value that it's changing to
    const checked: boolean = target.checked
    const currentMarkdown: string = checked ? '[ ]' : '[x]'
    const newMarkdown: string = checked ? '[x]' : '[ ]'

    const { body } = activity

    // based on all li elements in the whole className 'comment-body' with className 'task-list-item'
    // find the index of the task that was checked
    const taskIndex: number = Array.from(
      target.closest('.comment-body')?.querySelectorAll('.task-list-item') || [],
    ).findIndex((li: Element) => li === target.closest('li'))

    let replaceIndex: number = taskIndex

    // count the number of current markdowns in the body
    const allMarkdowns: string[] = body.match(/\[.\]/g) || []

    allMarkdowns.forEach((markdown: string, index: number) => {
      // does it match the current markdown?
      if (markdown !== currentMarkdown && index < taskIndex) replaceIndex--
    })

    // now find the indexes of the current markdown to replace
    const indexesOfCurrentMarkdownInBody: number[] = []
    let index: number = -1
    while ((index = body.indexOf(currentMarkdown, index + 1)) > -1) {
      indexesOfCurrentMarkdownInBody.push(index)
    }

    const indexToReplaceInBody: number | undefined = indexesOfCurrentMarkdownInBody[replaceIndex]
    if (indexToReplaceInBody === undefined) return

    const endReplaceIndex: number = indexToReplaceInBody + currentMarkdown.length

    // replace the current markdown with the new markdown
    const newBody: string =
      body.slice(0, indexToReplaceInBody) + newMarkdown + body.slice(endReplaceIndex)

    if (!newBody) return

    updateComment(activity, newBody, activity.files)
  }

  const handleRefClick = (ref: {
    entityId: string
    entityType: DetailsPanelEntityType
    activityId: string
  }) => {
    const { entityId, entityType, activityId } = ref
    const supportedTypes = ['version', 'task', 'folder']

    if (!entityType || !supportedTypes.includes(entityType))
      return console.log('Entity type not supported yet')

    if (!entityId || !entityType || !projectName) return console.log('No entity id or type found')

    // open the slide out
    openSlideOut({ entityId, entityType, projectName })
    // set highlighted activity
    setHighlightedActivities([activityId])
  }

  const handleFileExpand = ({ index, activityId }: { index: number; activityId: string }) => {
    const previewableFiles = Object.values(filteredActivitiesData)
      .reverse()
      .filter((a) => a.activityType == 'comment')
      .map((a) => ({
        id: a.activityId,
        files: a.files.filter((file: any) => isFilePreviewable(file.mime, file.ext)),
      }))
      .filter((a) => a.files.length > 0)

    // open image callback
    onOpenImage?.({ files: previewableFiles, activityId, index, projectName })
  }

  // a comment copied into the new comment input (comment menu > Duplicate)
  const [commentDuplicate, setCommentDuplicate] = useState<CommentDuplicate | null>(null)
  const canDuplicate = !hideCommentInput && !readOnly && !disabled
  const handleDuplicate = useCallback(
    (activity: CommentDuplicate['activity']) => {
      setCommentDuplicate({ key: uuid(), activity })
      setEditingId(FEED_NEW_COMMENT)
    },
    [setEditingId],
  )

  const loadingPlaceholders = useMemo(() => getLoadingPlaceholders(10), [])

  const lastVersionReview = useLastVersionReview({
    projectName,
    enabled: versionReview,
    entityIds: entities.map((e) => e.id),
    activities: transformedActivitiesData,
    loadingActivities: isLoadingNew,
    userName,
  })

  let warningMessage

  const header = scopeTabs ? (
    <PanelTabs
      tabs={SCOPE_TABS.filter((tab) => availableScopes.includes(tab.id))}
      selected={feedScope}
      onChange={(tab) => setFeedScope(tab as FeedScope)}
      tabTestId={(id) => `feed-scope-${id}`}
    />
  ) : (
    title
  )

  const searchFilter = (
    <FeedSearchFilter
      feedFilter={feedFilter}
      setFeedFilter={setFeedFilter}
      users={users}
      categories={categories}
      // useTransformActivities hides a version's related activity (of its task)
      supportsRelated={entityType !== 'version'}
      supportsReviewSession={supportsReviewSession}
      reviewSessionId={reviewSessionId}
      isLoading={isLoadingNew}
      onSearchTextChange={setSearchText}
      checklistCount={checklistCount}
      showQuickFilters={!header}
    />
  )

  return (
    <>
      <Styled.FeedContainer
        className="feed"
        style={{ '--feed-scrollbar-width': `${scrollbarWidth}px` } as React.CSSProperties}
      >
        {warningMessage && (
          <Styled.Warning>
            <Icon icon="info" />
            {warningMessage}
          </Styled.Warning>
        )}
        {header ? (
          <PanelTabHeader
            title={header}
            menu={
              <>
                <FeedHeaderItems
                  projectName={projectName}
                  entityType={entityType}
                  entities={entities}
                  filter={feedFilter}
                  entityListId={entityListId}
                />
                <FeedQuickFilters
                  filter={feedFilter}
                  onChange={setFeedFilter}
                  checklistCount={checklistCount}
                />
              </>
            }
            search={searchFilter}
            // the quick filters show on their own buttons
            searchActive={
              !!searchText ||
              !!feedFilter.conditions?.some(
                (c) => !('key' in c && ['comments', 'checklists'].includes(c.key)),
              )
            }
          />
        ) : (
          searchFilter
        )}
        <Styled.FeedContent ref={feedRef} className={clsx({ loading: isLoadingNew }, 'no-shimmer')}>
          {isLoadingNew
            ? loadingPlaceholders
            : filteredActivitiesData.map((activity) => (
                <ActivityItem
                  key={activity.activityId}
                  activity={activity}
                  annotationFrameStart={originFrameStarts[activity.origin?.id]}
                  onCheckChange={readOnly ? undefined : handleCommentChecked}
                  onDelete={readOnly ? undefined : deleteComment}
                  onUpdate={async (value, files, _refs, data) =>
                    await updateComment(activity, value, files, data)
                  }
                  onDuplicate={canDuplicate ? handleDuplicate : undefined}
                  projectInfo={projectInfo}
                  projectName={projectName}
                  entityType={entityType}
                  onReferenceClick={readOnly ? undefined : handleRefClick}
                  createdAts={entities.map((e) => e.createdAt)}
                  onFileExpand={handleFileExpand}
                  showOrigin={entities.length > 1}
                  filter={feedFilter}
                  editProps={{
                    projectName,
                    entities: entities,
                    entityType,
                  }}
                  isHighlighted={highlightedActivities.includes(activity.activityId)}
                  readOnly={readOnly}
                  statuses={statuses}
                  isSlideOut={isSlideOut}
                  isGuest={isGuest}
                />
              ))}
          {/* message when no versions published */}
          {filteredActivitiesData.length === 0 &&
            isVersionsFilter &&
            !hasCommentLikeFilter &&
            !isLoadingNew && <EmptyPlaceholder message="No versions published yet" icon="layers" />}
          {hasNextPage && loadNextPage && (
            <InView
              root={feedRef.current}
              onChange={(inView) => inView && loadNextPage()}
              rootMargin={'400px 0px 0px 0px'}
            >
              <Styled.LoadMore style={{ height: 0 }} onClick={() => loadNextPage()}>
                {isLoadingNextPage ? 'Loading more...' : 'Click to load more'}
              </Styled.LoadMore>
            </InView>
          )}
          {!isLoadingNew &&
            !feedFilter.conditions?.length &&
            !searchText &&
            createdFolder?.createdAt &&
            isValid(new Date(createdFolder.createdAt)) && (
              <CreationStyled.StatusChange>
                <CreationStyled.Body style={{ alignItems: 'center' }}>
                  <CreationStyled.Text>
                    Folder created at {formatDateTime(createdFolder.createdAt)} by
                  </CreationStyled.Text>
                  {createdFolder.createdBy && (
                    <UserImage
                      name={createdFolder.createdBy}
                      fullName={creator?.attrib?.fullName || undefined}
                      size={20}
                    />
                  )}
                  <CreationStyled.Text>
                    {creator?.attrib?.fullName || createdFolder.createdBy || 'Unknown'}
                  </CreationStyled.Text>
                </CreationStyled.Body>
              </CreationStyled.StatusChange>
            )}
        </Styled.FeedContent>
        {!hideCommentInput && (
          <CommentInput
            initValue={null}
            onSubmit={submitComment}
            isOpen={editingId === FEED_NEW_COMMENT}
            onClose={() => setEditingId(null)}
            onOpen={() => setEditingId(FEED_NEW_COMMENT)}
            disabled={disabled}
            isLoading={isLoadingNew || !entities.length || isSaving}
            versionReview={versionReview}
            lastOwnVersionReview={lastVersionReview}
            onReview={submitReview}
            duplicate={commentDuplicate}
            onDuplicateHandled={() => setCommentDuplicate(null)}
            saveDraft={saveCommentDrafts}
          />
        )}
      </Styled.FeedContainer>
    </>
  )
}
