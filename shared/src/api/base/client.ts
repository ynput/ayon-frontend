// Need to use the React-specific entry point to allow generating React hooks
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import type {
  BaseQueryApi,
  BaseQueryFn,
  FetchArgs,
  FetchBaseQueryError,
} from '@reduxjs/toolkit/query'
import type {
  BaseQueryArg,
  BaseQueryError,
  BaseQueryExtraOptions,
  BaseQueryResult,
} from './baseQueryTypes'
import { normalizeQueryError } from './queryError'

// https://github.com/reduxjs/redux-toolkit/discussions/3161
const combineBaseQueries =
  <
    DefaultBQ extends BaseQueryFn<any, any, any, any, any>,
    CaseBQs extends {
      predicate: (arg: unknown, api: BaseQueryApi, extraOptions: unknown) => boolean
      baseQuery: BaseQueryFn<any, any, any, any, any>
    }[],
    AllBQs extends DefaultBQ | CaseBQs[number]['baseQuery'] =
      | DefaultBQ
      | CaseBQs[number]['baseQuery'],
  >(
    defaultBQ: DefaultBQ,
    ...caseBQs: CaseBQs
  ): BaseQueryFn<
    BaseQueryArg<AllBQs>,
    BaseQueryResult<AllBQs>,
    BaseQueryError<AllBQs>,
    BaseQueryExtraOptions<AllBQs>
  > =>
  (arg, api, extraOptions) => {
    for (const { predicate, baseQuery } of caseBQs) {
      if (predicate(arg, api, extraOptions)) {
        return baseQuery(arg, api, extraOptions)
      }
    }
    return defaultBQ(arg, api, extraOptions)
  }

// Util function
export const buildOperations = (ids: string[], type: string, data: any) =>
  ids.map((id) => ({
    type: 'update',
    entityType: type,
    entityId: id,
    data,
  }))

const tagTypes = [
  'accessGroup',
  'actionConfig',
  'actions',
  'activity',
  'addonList',
  'addonSettings',
  'addonSettingsList',
  'addonSettingsOverrides',
  'addonSettingsSchema',
  'anatomyPresets',
  'attribute',
  'branch',
  'bundleList',
  'config',
  'connections',
  'customRoots',
  'dependencyPackage',
  'detail',
  'entities',
  'enum',
  'entitiesVersions',
  'entity',
  'entityActivities',
  'entityList',
  'entityListItem',
  'entityListItemsColumnStats',
  'entityListAttribute',
  'entityListFolder',
  'feedback',
  'folder',
  'folderColumnStats',
  'frontendModules',
  'hierarchy',
  'inbox',
  'info',
  'installerList',
  'kanban',
  'kanBanTask',
  'login',
  'marketAddon',
  'overviewTask',
  'tasksFolder',
  'product',
  'productColumnStats',
  'progress',
  'project',
  'projectAddons',
  'projects',
  'review',
  'secrets',
  'service',
  'session',
  'settingsAddons',
  'shared',
  'siteRoots',
  'siteSettings',
  'siteSettingsSchema',
  'tag',
  'task',
  'taskColumnStats',
  'team',
  'user',
  'userPool',
  'version',
  'versionColumnStats',
  'view',
  'viewer',
  'watchers',
  'workfile',
  'link',
  'linkSearchItem',
  'guest',
  'category',
]

const prepareHeaders = (headers: any) => {
  const storedAccessToken = localStorage.getItem('accessToken')
  if (storedAccessToken) {
    headers.set('Authorization', `Bearer ${storedAccessToken}`)
  }
  // @ts-ignore
  headers.set('X-Sender', window.senderId)

  return headers
}

type GraphqlErrorBody = { errors?: { message: string }[]; [key: string]: unknown }

export class GraphqlRequestError extends Error {
  constructor(
    public status: number,
    public body: GraphqlErrorBody,
    // the response text when it is not a GraphQL response (a proxy's error page, an empty body)
    public text?: string,
  ) {
    super(body.errors?.map(({ message }) => message).join('; ') || `GraphQL error ${status}`)
  }
}

/**
 * Sends a GraphQL document (the generated documents are strings) with its variables to /graphql.
 * Resolves to the response's data, throws GraphqlRequestError for an error status or GraphQL
 * errors. A plain fetch instead of graphql-request, which parsed every document with graphql.js
 * (about 15 KB gzip in the start up bundle) only to find its operation name.
 */
const requestGraphql = async (
  document: unknown,
  variables?: unknown,
  { headers, signal }: { headers?: HeadersInit; signal?: AbortSignal } = {},
) => {
  const requestHeaders = new Headers(headers)
  requestHeaders.set('Content-Type', 'application/json')
  requestHeaders.set('Accept', 'application/graphql-response+json, application/json')
  const response = await fetch(`${window.location.origin}/graphql`, {
    method: 'POST',
    headers: requestHeaders,
    body: JSON.stringify({ query: String(document), variables }),
    signal,
  })
  const text = await response.text()
  let body: (GraphqlErrorBody & { data?: unknown }) | null = null
  try {
    body = JSON.parse(text)
  } catch {
    // not JSON: handled below
  }
  if (!body || typeof body !== 'object') {
    throw new GraphqlRequestError(response.status, {}, text)
  }
  // an error status (its JSON detail kept), GraphQL errors, or a 200 without data
  if (!response.ok || body.errors?.length || !('data' in body)) {
    throw new GraphqlRequestError(response.status, body)
  }
  return body.data
}

/** For GraphQL requests outside RTK Query: `client.request(document, variables)`. */
export const client = {
  request: <T = any>(document: unknown, variables?: unknown): Promise<T> =>
    requestGraphql(document, variables, {
      headers: prepareHeaders(new Headers()),
    }) as Promise<T>,
}

// errors in the shape every RTK Query error has here: { status, data: { code, detail, ... } }
const graphqlError = ({ status, body, text }: GraphqlRequestError): FetchBaseQueryError => {
  // not a GraphQL response: its text as the detail (a status message for an empty body)
  if (text !== undefined)
    return { status, data: { code: status, detail: text.trim() || `GraphQL error ${status}` } }
  if (body.errors?.length) {
    return {
      status,
      data: {
        code: status,
        detail: body.errors.map(({ message }) => message).join('; '),
        errors: body.errors,
      },
    }
  }
  return { status, data: { ...body, status } }
}

const baseGraphqlQuery: BaseQueryFn<
  { document: unknown; variables?: unknown },
  unknown,
  FetchBaseQueryError
> = async ({ document, variables }, { signal }) => {
  try {
    const data = await requestGraphql(document, variables, {
      headers: prepareHeaders(new Headers()),
      signal,
    })
    return { data, meta: {} }
  } catch (error) {
    if (error instanceof GraphqlRequestError) return { error: graphqlError(error), meta: {} }
    throw error
  }
}

// check for 401 and redirect to login
const baseQuery = fetchBaseQuery({ baseUrl: '/', prepareHeaders: prepareHeaders })

const polymorphBaseQuery = combineBaseQueries(baseQuery, {
  baseQuery: baseGraphqlQuery,
  // variables are optional for graphql queries, the document alone identifies a graphql request
  predicate: (args: any) => !!args?.document,
})

// An interface, so the published types name it instead of writing it out for every endpoint.
export interface ApiBaseQuery
  extends BaseQueryFn<
    string | FetchArgs | { document: unknown; variables?: unknown },
    unknown,
    FetchBaseQueryError
  > {}

const baseQueryWithRedirect: ApiBaseQuery = async (args, api, extraOptions) => {
  const url = window.location.pathname
  const requestUrl: string = (typeof args === 'string' ? args : (args as any)?.url) || ''
  const shouldRedirectToLogin = () => {
    // a 401 from the Ynput Cloud connect endpoints does not mean the user session expired
    if (requestUrl.startsWith('/api/connect')) return
    if (!url.startsWith('/login')) {
      console.error('Unauthorized: 401 error')
      window.location.href = '/login'
    }
  }

  try {
    const result = await polymorphBaseQuery(args, api, extraOptions)

    // debug log errors
    if (result?.error) {
      console.error(`ERROR [${api.endpoint}]`, result.error)
    }

    // redirect to login if unauthorized
    if (result?.error) {
      const error = normalizeQueryError(result.error)
      if (error.status === 401) {
        shouldRedirectToLogin()
      }

      return { ...result, error }
    }

    return result
  } catch (error: any) {
    const normalizedError = normalizeQueryError(error)
    if (normalizedError.status === 401) {
      shouldRedirectToLogin()
    } else {
      console.error(error)
    }
    return { error: normalizedError }
  }
}

// Define the REST API and Graphql API
export const api = createApi({
  reducerPath: 'restApi',
  baseQuery: baseQueryWithRedirect,
  endpoints: () => ({}),
  tagTypes,
})
