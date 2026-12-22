import { getEntityId, getRequestErrorString } from '@shared/util'
import { formatISO } from 'date-fns'
import { toast } from 'react-toastify'
import { useFeedContext } from '../context/feed'
import type { SavedAnnotationMetadata } from '../index'
import { VersionReviewFeedback } from '../components/CommentInput/types'
import { getVerbForFeedbackBody } from '../components/ActivityVersionReview/ActivityVersionReviewHelpers'

// Type definitions
interface Entity {
  id: string
  subTitle?: string
}

interface File {
  id: string
  [key: string]: any
}

export interface Activity {
  activityId: string
  entityId: string
  body: string
  files: File[]
  [key: string]: any
}

interface CommentPatch {
  body: string
  activityType: string
  activityId: string
  entityId: string
  referenceType: string
  authorName: string
  authorFullName?: string
  createdAt: string
  files: File[]
  activityData: any
  reactions: any[]
  origin: {
    id: string
    type: string
    name?: string
  }
  author: {
    active: boolean
    deleted: boolean
  }
}

/** the entities a new comment goes on */
export type CommentTarget = {
  entityType: string
  entities: Entity[]
}

interface CommentMutationsProps {
  projectName: string
  entityType: string
  entities: Entity[]
  /** where new comments go, the feed's entities when not set */
  commentTarget?: CommentTarget
  filter: any
  entityListId?: string
}

interface CommentPayload {
  entityId: string
  newId: string
  subTitle?: string
  value: string
  files?: File[]
  data?: any
}

// does the body have a checklist anywhere in it
// * [ ] or * [x]
export const bodyHasChecklist = (body: string): boolean => {
  return body.includes('* [ ]') || body.includes('* [x]')
}

const useCommentMutations = ({
  projectName,
  entityType,
  entities = [],
  commentTarget,
  filter,
  entityListId,
}: CommentMutationsProps) => {
  const {
    createEntityActivity,
    updateActivity,
    deleteActivity,
    isUpdatingActivity,
    userName,
    userFullName,
    activityTypes,
  } = useFeedContext()
  const entityIds = entities.map((entity) => entity.id)

  const createPatch = ({
    entityId,
    newId,
    subTitle,
    value,
    files = [],
    data = {},
    originType = entityType,
  }: CommentPayload & { originType?: string }): CommentPatch => {
    const patch: CommentPatch = {
      body: value,
      activityType: 'comment',
      activityId: newId,
      entityId: entityId,
      referenceType: 'origin',
      authorName: userName,
      authorFullName: userFullName,
      createdAt: formatISO(new Date()),
      files: files,
      reactions: [],
      activityData: data,
      origin: {
        id: '8090c2dafcc811eeaf820242c0a80002',
        type: originType,
        name: subTitle,
      },
      author: {
        active: true,
        deleted: false,
      },
    }

    return patch
  }

  const submitComment = async (
    value: string,
    files: File[] = [],
    data: any = {}, // includes things like annotations and comment categories
  ): Promise<void> => {
    // map over all the entities and create a new comment for each
    let patchId: string | null = null
    const target = commentTarget ?? { entityType, entities }
    const promises = target.entities.map(({ id: entityId, subTitle }) => {
      const newId = getEntityId()
      if (!patchId) patchId = newId
      const fileIds = files.map((file) => file.id)

      const commentData = entityListId ? { ...data, entityList: entityListId } : data

      const newComment = {
        body: value,
        activityType: 'comment',
        id: newId,
        files: fileIds,
        data: commentData,
      }

      // filter out files which are transparent versions of an annotation
      const optimisticFiles = files.filter(
        ({ id }) =>
          !data.annotations?.some(
            (annotation: SavedAnnotationMetadata) => annotation.transparent === id,
          ),
      )

      // create a new patch for optimistic update
      const patch = createPatch({
        entityId,
        newId,
        subTitle,
        value,
        files: optimisticFiles,
        data,
        originType: target.entityType,
      })

      // we only need these args to update the cache of the original query (the feed's entities)
      const argsForCachingMatching = { entityIds, activityTypes }

      return createEntityActivity({
        projectName,
        entityType: target.entityType,
        entityId,
        data: newComment,
        patch,
        filter,
        ...argsForCachingMatching,
      })
    })

    const results = await Promise.all(promises)

    // check if any of the results have errors and throw an error if so
    const errors = results.filter((result) => result.error)
    if (errors.length > 0) {
      const errorMessage = getRequestErrorString(errors[0].error) || 'Failed to create comment'
      toast.error(errorMessage)
      throw new Error(errorMessage)
    }
  }

  const updateComment = async (
    activity: Activity,
    value: string,
    files: File[] = [],
    data: any = {},
  ): Promise<void> => {
    const fileIds = files.map((file) => file.id)

    const updatedActivity = {
      body: value,
      files: fileIds,
      data,
    }

    const patch = {
      ...activity,
      ...updatedActivity,
      files,
      activityData: data,
    }

    // we only need these args to update the cache of the original query
    const argsForCachingMatching = { entityType, entityIds, activityTypes }

    try {
      await updateActivity({
        projectName,
        data: updatedActivity,
        activityId: activity.activityId,
        entityId: activity.entityId,
        patch,
        filter,
        ...argsForCachingMatching,
      })
    } catch (error: any) {
      toast.error(getRequestErrorString(error))
      // so higher level can detect the error
      throw error
    }
  }

  const deleteComment = async (id: string, entityId: string, refs: any[] = []): Promise<void> => {
    // we only need these args to update the cache of the original query
    const argsForCachingMatching = { entityType, entityIds, activityTypes }

    if (!id) return

    try {
      await deleteActivity({
        projectName,
        activityId: id,
        entityId,
        filter,
        patch: { activityId: id },
        refs,
        ...argsForCachingMatching,
      })
    } catch (error) {
      // error is handled in the mutation
    }
  }

  const submitReview = async (feedback: VersionReviewFeedback): Promise<void> => {
    // map over all the entities and create a new comment for each
    let patchId: string | null = null
    const promises = entities.map(({ id: entityId, subTitle }) => {
      const newId = getEntityId()
      if (!patchId) patchId = newId

      const data = { feedback, entityList: entityListId }
      const newReview = {
        body: getVerbForFeedbackBody(feedback, entityType),
        activityType: 'version.review',
        id: newId,
        data,
      }

      // create a new patch for optimistic update
      const patch = createPatch({ entityId, newId, subTitle, value: '', data })

      return createEntityActivity({
        projectName,
        entityType,
        entityId,
        data: newReview,
        patch,
        filter,
      })
    })

    await Promise.all(promises)
  }

  return {
    submitComment,
    updateComment,
    deleteComment,
    submitReview,
    isSaving: isUpdatingActivity,
  }
}

export default useCommentMutations
