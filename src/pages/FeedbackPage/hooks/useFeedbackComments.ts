import { useMemo } from 'react'
import {
  getProjectStates,
  getWatermark,
  useGetFeedbackCommentsInfiniteQuery,
  type FeedbackComment,
  type FeedbackCommentsArgs,
} from '@/services/feedback/getFeedbackComments'

// the loaded comments of all projects, newest first, cut at the watermark so the list never
// shows a comment before an older-but-unloaded one of another project would fit in
const useFeedbackComments = (args: FeedbackCommentsArgs, { skip }: { skip: boolean }) => {
  const query = useGetFeedbackCommentsInfiniteQuery(args, {
    skip: skip || !args.projectNames.length,
    refetchOnMountOrArgChange: true,
  })
  // not data: a skipped query (no projects selected) keeps the last projects' pages there
  const pages = query.currentData?.pages

  const comments = useMemo<FeedbackComment[]>(() => {
    if (!pages) return []
    const watermark = getWatermark(getProjectStates(pages))
    return pages
      .flatMap((page) => page.comments)
      .filter((comment) => !watermark || Date.parse(comment.createdAt) >= Date.parse(watermark))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  }, [pages])

  return { ...query, comments }
}

export default useFeedbackComments
