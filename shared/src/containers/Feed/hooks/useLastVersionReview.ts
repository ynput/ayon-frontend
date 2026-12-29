import { useGetActivitiesQuery } from '@shared/api'
import type { FeedActivity } from '@shared/api'
import { useMemo } from 'react'

type Args = {
  projectName: string
  enabled: boolean
  entityIds: string[]
  activities: FeedActivity[]
  loadingActivities: boolean
  userName: string
}

export function useLastVersionReview({
  projectName,
  enabled,
  entityIds,
  activities,
  loadingActivities,
  userName,
}: Args) {
  const existingActivity = useMemo(
    () =>
      activities.find(
        (a) =>
          a.activityType === 'version.review' &&
          a.authorName === userName &&
          // the feed can show other versions' reviews too
          (entityIds.includes(a.entityId ?? '') || entityIds.includes(a.origin?.id ?? '')),
      ),
    [activities, userName, entityIds.join()],
  )

  const skip = Boolean(entityIds.length === 0 || !enabled || loadingActivities || existingActivity)

  const { data: lastVersionReviewResult } = useGetActivitiesQuery(
    {
      projectName,
      entityIds,
      activityTypes: ['version.review'],
      last: 1,
      authors: [userName],
    },
    { skip },
  )

  const lastVersionReview = useMemo(() => {
    return existingActivity ?? lastVersionReviewResult?.activities.at(-1)
  }, [existingActivity, lastVersionReviewResult])

  return lastVersionReview
}
