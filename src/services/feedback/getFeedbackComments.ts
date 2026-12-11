import { gqlApi } from '@shared/api'
import type { GetFeedbackCommentsQuery, GetFeedbackCommentsQueryVariables } from '@shared/api'
import { transformActivityData } from '@shared/api/queries/activities/util/activitiesHelpers'
import type { FeedActivity } from '@shared/api/queries/activities/types'
import { normalizeQueryError } from '@shared/api/base/queryError'

// per project and request: a studio view starts with one page from every project
export const FEEDBACK_PAGE_SIZE = 50
// projects asked at once, the browser runs 6 requests per host
const CONCURRENCY = 6

export type FeedbackComment = FeedActivity & {
  projectName: string
  entityType: string
  entityId: string
}

export interface FeedbackCommentsArgs {
  projectNames: string[]
  folderIds?: string[] | null
  entityStatuses?: string[] | null
  taskTypes?: string[] | null
  productTypes?: string[] | null
  authors?: string[] | null
  filter?: string
}

// where a project's comments stopped: hasMore projects still have older comments
export type FeedbackProjectState = {
  cursor: string | null
  hasMore: boolean
  oldest: string | null
}

export type FeedbackCommentsPage = {
  comments: FeedbackComment[]
  projects: Record<string, FeedbackProjectState>
}

// null asks every project for its first page
type PageParam = { projects: Record<string, string> | null }

// the latest state of every project over all loaded pages
export const getProjectStates = (pages: FeedbackCommentsPage[]) =>
  pages.reduce<Record<string, FeedbackProjectState>>(
    (acc, page) => ({ ...acc, ...page.projects }),
    {},
  )

// comments of a project that still has older ones can interleave with the newest of those,
// so only the comments at or after the newest of these stops are final
export const getWatermark = (states: Record<string, FeedbackProjectState>): string | null =>
  Object.values(states)
    .filter((s) => s.hasMore && s.oldest)
    .reduce<string | null>(
      (acc, s) => (!acc || Date.parse(s.oldest!) > Date.parse(acc) ? s.oldest : acc),
      null,
    )

const fetchProjectPage = async (
  dispatch: any,
  args: FeedbackCommentsArgs,
  projectName: string,
  cursor: string,
) => {
  const variables: GetFeedbackCommentsQueryVariables = {
    projectName,
    folderIds: args.folderIds,
    entityStatuses: args.entityStatuses,
    taskTypes: args.taskTypes,
    productTypes: args.productTypes,
    authors: args.authors,
    filter: args.filter,
    last: FEEDBACK_PAGE_SIZE,
    cursor,
  }
  // unsubscribed: the page is read here, the infinite query owns the cache
  return dispatch(
    gqlApi.endpoints.GetFeedbackComments.initiate(variables, {
      forceRefetch: true,
      subscribe: false,
    }),
  )
}

const transformProjectPage = (
  data: GetFeedbackCommentsQuery,
): { comments: FeedbackComment[]; state: FeedbackProjectState } => {
  // the page comes from another endpoint's cache, which is frozen, and the transform
  // moves nested fields around
  const { edges, pageInfo } = structuredClone(data.project.activities)
  const { activities } = transformActivityData(edges as any, pageInfo as any)
  const comments = activities as unknown as FeedbackComment[]
  const oldest = comments.reduce<string | null>(
    (acc, c) => (!acc || Date.parse(c.createdAt) < Date.parse(acc) ? c.createdAt : acc),
    null,
  )
  return {
    comments,
    state: { cursor: pageInfo.endCursor ?? null, hasMore: pageInfo.hasPreviousPage, oldest },
  }
}

const runPooled = async <T>(items: string[], task: (item: string) => Promise<T>) => {
  const results: T[] = []
  for (let i = 0; i < items.length; i += CONCURRENCY) {
    results.push(...(await Promise.all(items.slice(i, i + CONCURRENCY).map(task))))
  }
  return results
}

export const feedbackApi = gqlApi.injectEndpoints({
  endpoints: (build) => ({
    getFeedbackComments: build.infiniteQuery<FeedbackCommentsPage, FeedbackCommentsArgs, PageParam>(
      {
        infiniteQueryOptions: {
          initialPageParam: { projects: null },
          // the next page asks only the project whose stop holds the watermark back
          getNextPageParam: (_lastPage, allPages) => {
            const states = getProjectStates(allPages)
            const watermark = getWatermark(states)
            if (!watermark) return undefined
            const [projectName, state] = Object.entries(states).find(
              ([, s]) => s.hasMore && s.oldest === watermark,
            )!
            return { projects: { [projectName]: state.cursor ?? '' } }
          },
        },
        queryFn: async ({ queryArg, pageParam }, api) => {
          const cursors =
            pageParam.projects ??
            Object.fromEntries(queryArg.projectNames.map((name) => [name, '']))
          const projectNames = Object.keys(cursors)

          const results = await runPooled(projectNames, (name) =>
            fetchProjectPage(api.dispatch, queryArg, name, cursors[name]),
          )

          const page: FeedbackCommentsPage = { comments: [], projects: {} }
          let firstError: unknown = null
          results.forEach((result: any, i) => {
            const projectName = projectNames[i]
            if (result.error || !result.data) {
              firstError ??= result.error
              // an archived or unreadable project must not hide the comments of the others
              page.projects[projectName] = { cursor: null, hasMore: false, oldest: null }
              return
            }
            const { comments, state } = transformProjectPage(result.data)
            page.comments.push(...comments)
            page.projects[projectName] = state
          })

          // passed through as-is: rewrapping loses the resolver's `detail`
          const allFailed = results.every((result: any) => result.error || !result.data)
          if (firstError && allFailed) return { error: normalizeQueryError(firstError) }
          return { data: page }
        },
        keepUnusedDataFor: 30,
        providesTags: [{ type: 'activity', id: 'LIST' }],
      },
    ),
  }),
})

export const { useGetFeedbackCommentsInfiniteQuery } = feedbackApi
