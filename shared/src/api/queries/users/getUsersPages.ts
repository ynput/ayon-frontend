import { gqlApi } from '@shared/api/generated'
import type { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
import { CLOUD_USER, transformUserNode, USER_LIST_FIELDS } from './usersHelpers'
import type { UserListItem } from './usersHelpers'

const USERS_PAGE_SIZE = 200
// names alone are small
const USER_NAMES_PAGE_SIZE = 2000

// not `UserList`: that query loads every user
const USERS_PAGE_QUERY = `
  query UsersPage($filter: String, $search: String, $sortBy: [String!], $first: Int, $after: String) {
    users(filter: $filter, search: $search, sortBy: $sortBy, first: $first, after: $after) {
      edges { node { ${USER_LIST_FIELDS} } }
      pageInfo { hasNextPage endCursor }
    }
  }
`

const USERS_BY_NAMES_QUERY = `
  query UsersByNames($names: [String!]!, $first: Int) {
    users(names: $names, first: $first) {
      edges { node { ${USER_LIST_FIELDS} } }
    }
  }
`

const USER_NAMES_QUERY = `
  query UserNames(
    $names: [String!], $filter: String, $search: String, $sortBy: [String!], $first: Int, $after: String
  ) {
    users(
      names: $names, filter: $filter, search: $search, sortBy: $sortBy, first: $first, after: $after
    ) {
      edges { node { name } }
      pageInfo { hasNextPage endCursor }
    }
  }
`

const COUNT = `calculateSpecificStatistics: [{ field: "name", aggregations: [COUNT] }]`

const USER_COUNTS_QUERY = `
  query UserCounts(
    $total: String, $active: String, $admins: String, $managers: String, $services: String
  ) {
    total: users(filter: $total, ${COUNT}) { fieldStats { count } }
    active: users(filter: $active, ${COUNT}) { fieldStats { count } }
    admins: users(filter: $admins, ${COUNT}) { fieldStats { count } }
    managers: users(filter: $managers, ${COUNT}) { fieldStats { count } }
    services: users(filter: $services, ${COUNT}) { fieldStats { count } }
  }
`

/** The users of the page: `filter` is applied together with `search`, both by the server */
export type UsersPageArgs = {
  filter?: QueryFilter
  search?: string
  /** column ids, `-` in front of one sorts it descending */
  sortBy?: string[]
}

export type UsersPage = { users: UserListItem[]; cursor?: string; hasMore: boolean }

export type UserCounts = Record<'total' | 'active' | 'admins' | 'managers' | 'services', number>

const buildFilter = (...conditions: NonNullable<QueryFilter['conditions']>) =>
  JSON.stringify({
    operator: 'and',
    conditions: [{ key: 'name', operator: 'ne', value: CLOUD_USER }, ...conditions],
  })

const buildVariables = ({ filter, search, sortBy }: UsersPageArgs) => ({
  filter: filter?.conditions?.length ? buildFilter(filter) : buildFilter(),
  search: search || undefined,
  sortBy: sortBy?.length ? sortBy : undefined,
})

const isLevel = (operator: 'in' | 'notin', level: string) => ({
  key: 'accessLevel',
  operator,
  value: [level],
})

const LIST_TAG = { type: 'user', id: 'LIST' } as const

const usersPagesApi = gqlApi.injectEndpoints({
  endpoints: (build) => ({
    getUsersPages: build.infiniteQuery<UsersPage, UsersPageArgs & { selfName?: string }, string>({
      infiniteQueryOptions: {
        initialPageParam: '',
        getNextPageParam: ({ hasMore, cursor }) => (hasMore ? cursor : undefined),
      },
      query: ({ queryArg, pageParam }) => ({
        document: USERS_PAGE_QUERY,
        variables: {
          ...buildVariables(queryArg),
          first: USERS_PAGE_SIZE,
          after: pageParam || undefined,
        },
      }),
      transformResponse: (res: any, _meta, { queryArg }) => ({
        users: res.users.edges.map((e: any) => transformUserNode(e.node, queryArg.selfName)),
        cursor: res.users.pageInfo.endCursor ?? undefined,
        hasMore: res.users.pageInfo.hasNextPage,
      }),
      providesTags: (res) => [
        LIST_TAG,
        ...(res?.pages ?? []).flatMap(({ users }) =>
          users.map(({ name }) => ({ type: 'user' as const, id: name })),
        ),
      ],
    }),
    // users the page has not loaded; names that are not users are left out
    getUsersByNames: build.query<UserListItem[], { names: string[]; selfName?: string }>({
      query: ({ names }) => ({
        document: USERS_BY_NAMES_QUERY,
        variables: { names, first: names.length },
      }),
      transformResponse: (res: any, _meta, { selfName }) =>
        res.users.edges.map((e: any) => transformUserNode(e.node, selfName)),
      providesTags: (res) => [
        LIST_TAG,
        ...(res ?? []).map(({ name }) => ({ type: 'user' as const, id: name })),
      ],
    }),
    /** The names of all matching users in the order of the table, or of the given ones */
    getUserNames: build.query<string[], UsersPageArgs & { names?: string[] }>({
      queryFn: async ({ names: only, ...args }, _api, _extra, baseQuery) => {
        const names: string[] = []
        let after: string | undefined
        do {
          const result = await baseQuery({
            document: USER_NAMES_QUERY,
            variables: {
              ...buildVariables(args),
              names: only,
              first: USER_NAMES_PAGE_SIZE,
              after,
            },
          })
          if (result.error) return { error: result.error }
          const { edges, pageInfo } = (result.data as any).users
          names.push(...edges.map((e: any) => e.node.name))
          after = pageInfo.hasNextPage ? pageInfo.endCursor : undefined
        } while (after)
        return { data: [...new Set(names)] }
      },
      // read once when needed: the users can change while nothing shows the names
      keepUnusedDataFor: 0,
    }),
    getUserCounts: build.query<UserCounts, void>({
      query: () => ({
        document: USER_COUNTS_QUERY,
        variables: {
          total: buildFilter(isLevel('notin', 'service')),
          active: buildFilter(isLevel('notin', 'service'), { key: 'active', value: true as any }),
          admins: buildFilter(isLevel('in', 'admin')),
          managers: buildFilter(isLevel('in', 'manager')),
          services: buildFilter(isLevel('in', 'service')),
        },
      }),
      transformResponse: (res: any) =>
        Object.fromEntries(
          Object.entries(res).map(([key, users]: [string, any]) => [
            key,
            users.fieldStats?.[0]?.count ?? 0,
          ]),
        ) as UserCounts,
      providesTags: [LIST_TAG],
    }),
  }),
  overrideExisting: true,
})

export const {
  useGetUsersPagesInfiniteQuery,
  useGetUsersByNamesQuery,
  useGetUserNamesQuery,
  useGetUserCountsQuery,
} = usersPagesApi
