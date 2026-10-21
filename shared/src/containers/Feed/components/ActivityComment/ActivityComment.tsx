import clsx from 'clsx'
import { useCallback, useId, useMemo, useRef } from 'react'
import ReactMarkdown from 'react-markdown'
import emoji from 'remark-emoji'
import remarkGfm from 'remark-gfm'
import remarkDirective from 'remark-directive'
import remarkDirectiveRehype from 'remark-directive-rehype'

import CommentInput from '../CommentInput/CommentInput'
import Reactions from '../ReactionContainer/Reactions'
import { Reaction } from '../ReactionContainer/types'
import useReferenceTooltip from '../../hooks/useReferenceTooltip'
import FilesGrid, { FilesGridProps } from '../FilesGrid/FilesGrid'

import { getTextRefs } from './getTextRefs'
import * as Styled from './ActivityComment.styled'
import CommentWrapper from './CommentWrapper'
import { isFilePreviewable } from '../FileUploadPreview'
import {
  getProjectFileId,
  getInlineMediaFileIds,
  normalizeLegacyMarkdown,
  renderMediaParagraph,
  renderYouTubeParagraph,
} from '@shared/components/MarkdownEditor'
import { aTag, blockquoteTag, codeTag, inputTag } from './ActivityMarkdownComponents'
import { mapGraphQLReactions } from './mappers'
import { Icon } from '@ynput/ayon-react-components'
import ActivityStatus from '../ActivityStatus/ActivityStatus'
import { useFeedContext } from '../../context/FeedContext'
import { confirmDelete } from '../../../../util'
import ActivityHeader, { ActivityHeaderProps } from '../ActivityHeader/ActivityHeader'
import { MenuContainer } from '@shared/components/Menu/MenuContainer'
import { useMenuContext } from '@shared/context/MenuContext'
import type { Status } from '../../../ProjectTreeTable/types/project'
import { SavedAnnotationMetadata } from '../../index'
import { useDetailsPanelContext, getActivityFrameLink } from '@shared/context/DetailsPanelContext'
import { useBlendedCategoryColor } from '../CommentInput/hooks/useBlendedCategoryColor'
import { CategoryTag } from '../ActivityCategorySelect/CategoryTag'
import ActivityCommentMenu from './ActivityCommentMenu'
import { useCategoryData } from '../../hooks/useCategoryData'
import { getActivityUserName } from '../../helpers/getActivityUserName'
import { copyToClipboard } from '@shared/util'

type Props = {
  activity: any
  onCheckChange?: Function
  onDelete?: (activityId: string, entityId: string, refs: any) => Promise<void>
  onUpdate?: (value: any, files: any, refs?: any, data?: any) => Promise<void>
  // copy the comment into the new comment input (more menu)
  onDuplicate?: (activity: any) => void
  projectInfo: any
  editProps?: {
    disabled: boolean
    isLoading: boolean
  }
  projectName: string
  entityType: string
  onReferenceClick?: ActivityHeaderProps['onReferenceClick']
  onFileExpand?: FilesGridProps['onExpand']
  showOrigin?: boolean
  isHighlighted?: boolean
  readOnly?: boolean
  isSlideOut?: boolean
  statuses: Status[]
}

const ActivityComment = ({
  activity = {},
  onCheckChange,
  onDelete,
  onUpdate,
  onDuplicate,
  projectInfo,
  editProps,
  projectName,
  entityType,
  onReferenceClick,
  onFileExpand,
  showOrigin,
  isHighlighted,
  readOnly,
  statuses = [],
}: Props) => {
  const {
    userName,
    createReaction,
    deleteReaction,
    editingId,
    setEditingId,
    isGuest,
    userTeamNames,
  } = useFeedContext()

  const moreRef = useRef<HTMLButtonElement>(null)
  const { toggleMenuOpen, menuOpen } = useMenuContext()

  const { categoryData, categoryNotFound } = useCategoryData(activity?.activityData?.category)
  // Compute blended background color for category
  const blendedCategoryColor = useBlendedCategoryColor(categoryData?.color)

  let {
    body,
    authorName,
    authorFullName,
    createdAt,
    referenceType,
    entityId,
    activityId,
    author,
    isOwner,
    files = [],
    origin,
  } = activity
  if (!authorName) authorName = author?.name || ''
  authorFullName = getActivityUserName({ name: authorName, label: authorFullName })

  // the same comment can be shown twice at once (e.g. in the viewer and the details panel behind
  // it), each copy has its own menu
  const instanceId = useId()
  const menuId = `activity-comment-menu-${activityId}-${instanceId}`
  const isMenuOpen = menuOpen === menuId

  const { onGoToFrame, setHighlightedActivities, user, commentFrameLink } = useDetailsPanelContext()
  const isAdmin = !!user?.data?.isAdmin
  const canDelete = isOwner || isAdmin
  // admins can edit anyone's comment (the backend allows it)
  const canEdit = isOwner || isAdmin

  const handleEditComment = () => {
    setEditingId(activityId)
  }

  const handleEditCancel = () => {
    // close the edit comment
    setEditingId(null)
  }

  const handleSave = async (value: any, files: any, data?: any) => {
    await onUpdate?.(value, files, undefined, data)
    setEditingId(null)
  }

  const isEditing = editingId === activityId

  // a link to a comment in this feed highlights it, other comments open in a new tab
  const handleActivityLinkClick = ({ activityId, url }: { activityId: string; url: string }) => {
    if (document.getElementById(activityId)) setHighlightedActivities([activityId])
    else window.open(url, '_blank', 'noreferrer')
  }

  const isRef = referenceType !== 'origin' || showOrigin

  const handleDelete = async () => {
    const refs = getTextRefs(body)

    // if the comment is a reference, (it's origin is not the entity)
    // we need to delete the reference from the origin as well
    // add it to the refs to delete
    if (isRef && origin) {
      refs.push({ id: origin.id, type: origin.type })
    }

    // note: body is used to match other refs to delete
    onDelete && (await onDelete(activityId, entityId, refs))
  }

  const deleteConfirmation = () => {
    confirmDelete({
      title: 'Delete comment',
      message: 'Are you sure you want to delete this comment?',
      accept: async () => {
        await handleDelete()
      },
    })
  }

  const [, setRefTooltip] = useReferenceTooltip()

  const mappedReactions = useMemo(
    () => mapGraphQLReactions(activity.reactions, userName),
    [[...(activity.reactions || [])]],
  )

  const reactionChangeHandler = (reaction: Reaction) => {
    if (reaction.isActive) {
      createReaction({
        projectName: projectName,
        // @ts-ignore exposed endpoint doesn't need the username, we still need to pass it for the optimistic update
        userName: userName,
        activityId: activityId,
        createReactionModel: {
          reaction: reaction.type,
        },
      })
    } else {
      deleteReaction({
        projectName: projectName,
        // @ts-ignore exposed endpoint doesn't need the username, we still need to pass it for the optimistic update
        userName: userName,
        activityId: activityId,
        reaction: reaction.type,
      })
    }
  }

  const onAnnotationClick = useCallback(
    (file: any) => {
      if (!file.annotation) return
      // annotation frame numbers are 1-based
      onGoToFrame?.((file.annotation as SavedAnnotationMetadata).range[0])
      setHighlightedActivities([activityId])
    },
    [onGoToFrame],
  )

  // files shown as image / video blocks in the text are not repeated as attachments
  const inlineFileIds = useMemo(() => getInlineMediaFileIds(body), [body])
  const attachments = useMemo(
    () => (files || []).filter((file: any) => !inlineFileIds.has(file.id)),
    [files, inlineFileIds],
  )

  // clicking an image / video block opens the attachment preview (the index is among all the
  // previewable files of the comment, like for attachments)
  const openInlineFile = (src: string) => {
    const id = getProjectFileId(src)
    const previewable = (files || []).filter((f: any) => isFilePreviewable(f.mime, f.ext))
    const index = previewable.findIndex((f: any) => f.id === id)
    if (index !== -1) onFileExpand?.({ files: previewable, index, activityId })
  }

  // comments written with the legacy editor use `&nbsp;` spacer paragraphs, show them like new ones
  const displayBody = useMemo(() => normalizeLegacyMarkdown(body || ''), [body])

  // the frame (range) this comment is linked to, if any
  const frameLink = useMemo(() => getActivityFrameLink(activity), [activity])
  const formatFrame = commentFrameLink?.formatFrame ?? String
  const onFrameLinkClick = () => {
    if (!frameLink) return
    // hosts without frame link support can still jump to the first frame
    if (commentFrameLink) commentFrameLink.goTo(frameLink)
    else onGoToFrame?.(frameLink.startFrame)
    setHighlightedActivities([activityId])
  }

  return (
    <>
      <Styled.Comment
        className={clsx('comment', {
          isOwner,
          isEditing,
          isHighlighted,
          category: !!categoryData && !isGuest,
          menuOpen: isMenuOpen,
        })}
        id={activityId}
        $categoryPrimary={categoryData?.color}
        $categoryTertiary={blendedCategoryColor.primary}
        $categorySecondary={blendedCategoryColor.secondary}
      >
        <ActivityHeader
          name={authorName}
          fullName={authorFullName}
          date={createdAt}
          isRef={isRef}
          activity={activity}
          // projectInfo={projectInfo}
          projectName={projectName}
          entityType={entityType}
          onReferenceClick={onReferenceClick}
          onReferenceTooltip={setRefTooltip}
          children={undefined}
        />
        <Styled.Body className={clsx('comment-body', { isEditing })}>
          {!readOnly && (
            <Styled.Tools className={'tools'}>
              {canEdit && (
                <Styled.ToolButton icon="edit_square" onClick={handleEditComment} variant="text" />
              )}
              <Styled.ToolButton
                icon="more_horiz"
                ref={moreRef}
                onClick={(e) => {
                  e.stopPropagation()
                  toggleMenuOpen(menuId)
                }}
                className={isMenuOpen ? 'active' : ''}
              />
            </Styled.Tools>
          )}

          {!isEditing && !isGuest && categoryData && (
            <CategoryTag
              value={categoryData.name}
              color={categoryData.color}
              style={{
                top: -4,
                left: -4,
              }}
              isCompact
              data-tooltip={
                categoryNotFound ? 'Category not found. It may have been deleted.' : undefined
              }
              data-tooltip-delay={0}
            />
          )}

          {isEditing ? (
            <CommentInput
              initValue={body}
              initFiles={files}
              initCategory={categoryData?.name}
              data={activity.activityData}
              isEditing
              entityId={entityId}
              onClose={handleEditCancel}
              onSubmit={handleSave}
              isOpen={true}
              {...editProps}
            />
          ) : (
            <>
              {frameLink && (
                <Styled.FrameLink
                  onClick={onFrameLinkClick}
                  disabled={!commentFrameLink && !onGoToFrame}
                  data-tooltip={
                    frameLink.endFrame > frameLink.startFrame
                      ? 'Go to frames and set in/out points'
                      : 'Go to frame'
                  }
                  data-testid="comment-frame-link-chip"
                >
                  <Icon icon="timer" />
                  {frameLink.endFrame > frameLink.startFrame
                    ? `${formatFrame(frameLink.startFrame)}-${formatFrame(frameLink.endFrame)}`
                    : formatFrame(frameLink.startFrame)}
                </Styled.FrameLink>
              )}
              <CommentWrapper>
                <ReactMarkdown
                  remarkPlugins={[remarkGfm, emoji, remarkDirective, remarkDirectiveRehype]}
                  urlTransform={(url) => url}
                  components={{
                    // a links
                    // @ts-ignore
                    a: (props) =>
                      // @ts-ignore
                      aTag(props, {
                        entityId,
                        userName,
                        userTeamNames,
                        projectName,
                        projectInfo,
                        onReferenceClick,
                        onReferenceTooltip: setRefTooltip,
                        activityId,
                        categoryPrimary: categoryData?.color,
                        categorySecondary: blendedCategoryColor.secondary,
                        onActivityLinkClick: handleActivityLinkClick,
                        statuses,
                      }),
                    // checkbox inputs
                    // @ts-ignore
                    input: (props) => inputTag(props, { activity, onCheckChange }),
                    // code syntax highlighting
                    // eslint-disable-next-line
                    // @ts-ignore
                    code: (props) => codeTag(props),
                    // @ts-ignore
                    blockquote: (props) => blockquoteTag(props),
                    // @ts-ignore
                    tip: (props) => (
                      <Styled.Tip>
                        <Icon icon="info" />
                        {props.children}
                      </Styled.Tip>
                    ),
                    // a video url on its own line is an embedded video
                    // @ts-ignore
                    p: (props) =>
                      renderMediaParagraph(props, { onOpen: openInlineFile }) ??
                      renderYouTubeParagraph(props) ?? <p>{props.children}</p>,
                    // @ts-ignore
                    status: (props) => {
                      return (
                        <ActivityStatus name={props.id} statuses={statuses}>
                          {props.children}
                        </ActivityStatus>
                      )
                    },
                  }}
                >
                  {displayBody}
                </ReactMarkdown>
              </CommentWrapper>
              {/* file uploads */}
              {/* @ts-ignore */}
              <FilesGrid
                files={attachments}
                isCompact={attachments.length > 6}
                activityId={activityId}
                projectName={projectName}
                isDownloadable
                onExpand={onFileExpand}
                onAnnotationClick={onAnnotationClick}
                onRemove={undefined}
              />
            </>
          )}

          {!isEditing && (
            <div style={{ marginTop: '16px' }}>
              {mappedReactions && (
                <Reactions
                  reactions={mappedReactions}
                  changeHandler={reactionChangeHandler}
                  readOnly={readOnly}
                  category={categoryData && !isGuest ? categoryData.name : undefined}
                  categoryPrimary={categoryData?.color}
                  categorySecondary={blendedCategoryColor.secondary}
                  categoryTertiary={blendedCategoryColor.primary}
                />
              )}
            </div>
          )}
        </Styled.Body>
      </Styled.Comment>

      <MenuContainer
        target={moreRef.current}
        id={menuId}
        align="right"
        onClose={(e: any) => {
          e?.stopPropagation()
          toggleMenuOpen(false)
        }}
      >
        <ActivityCommentMenu
          onDelete={canDelete && onDelete ? deleteConfirmation : undefined}
          onEdit={canEdit ? handleEditComment : undefined}
          // the markdown, which pastes back into an editor with its mentions and formatting
          onCopyText={displayBody ? () => copyToClipboard(displayBody) : undefined}
          onDuplicate={onDuplicate ? () => onDuplicate(activity) : undefined}
          activityId={activityId}
          onSelect={() => toggleMenuOpen(false)}
          projectName={projectName}
          entity={origin ?? (entityId ? { id: entityId, type: entityType } : undefined)}
        />
      </MenuContainer>
    </>
  )
}

export default ActivityComment
