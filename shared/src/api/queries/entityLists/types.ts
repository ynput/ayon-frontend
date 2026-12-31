import {
  EntityComment,
  GetListItemsQuery,
  GetListsItemsForReviewSessionQuery,
  GetListsQuery,
} from '@shared/api/generated'

// Define the type for our transformed lists data
type QueryEntityList = GetListsQuery['project']['entityLists']['edges'][number]['node']
export type EntityList = Omit<QueryEntityList, 'data'> & {
  entityType: 'folder' | 'version' | 'task' | 'product'
  data: Record<string, any>
  attrib: Record<string, any>
}

// Define the result type for lists query
export type GetListsResult = {
  pageInfo: {
    hasNextPage: boolean
    endCursor?: string | null
  }
  lists: EntityList[]
}

// Define the page param type for infinite query
export type ListsPageParam = {
  cursor: string
}

export type QueryEntityListsItemsForReviewSession =
  GetListsItemsForReviewSessionQuery['project']['entityLists']['edges'][number]['node']

export type GetListsItemsForReviewSessionResult = {
  pageInfo: {
    hasNextPage: boolean
    endCursor?: string | null
  }
  lists: QueryEntityListsItemsForReviewSession[]
}

// Extra types from the query
type QueryEntityListItemEdge =
  GetListItemsQuery['project']['entityLists']['edges'][number]['node']['items']['edges'][number]

type ItemNodeData = {
  name: string
  status: string
  tags: string[]
  taskType?: string
  folderType?: string
  productType?: string
  parentId?: string
  folderId?: string
  assignees?: string[]
  label?: string
  ownAttrib: string[]
  parents?: string[]
  subtasks?: string[]
  latestComments?: EntityComment[]
  folder?: {
    folderType: string
  }
  product?: {
    folderId?: string
    productType: string
    productBaseType?: string
    folder: {
      folderType: string
    }
  }
  task?: {
    id?: string
    folderId?: string
    taskType: string
    name?: string
    label?: string
  }
}

export type QueryEntityListItemNode = QueryEntityListItemEdge['node'] & ItemNodeData

// listAttrib: values set on the list item, entityAttrib: the entity's values.
// What a cell shows is resolved from both (see ProjectListsPage/listValues).
type ListItemValues = {
  listAttrib: Record<string, unknown>
  entityAttrib: Record<string, unknown>
  // the attribute names both were loaded with, all of them when not set (see attribNames)
  loadedAttribNames?: string[] | null
}

export type EntityListItem = NonNullable<QueryEntityListItemNode> &
  Omit<QueryEntityListItemEdge, 'node' | 'itemAttrib' | 'entityAttrib'> &
  ListItemValues
// Define the result type for items query
export type GetListItemsResult = {
  pageInfo: {
    hasNextPage: boolean
    // set when paginating descending (last/before); see getListItemsInfinite
    hasPreviousPage?: boolean | null
    endCursor?: string | null
  }
  items: (QueryEntityListItemNode &
    Omit<QueryEntityListItemEdge, 'node' | 'itemAttrib' | 'entityAttrib'> &
    ListItemValues)[]
}

export type ListItemsPageParam = {
  cursor: string
}

// websocket message summary
export type ListItemMessage = {
  project: string
  createdAt: string
  updatedAt: string
  id: string
  status: string
  topic: 'entity_list.changed' | 'entity_list.created' | 'entity_list.deleted'
  summary: {
    count: EntityList['count']
    entity_list_type: EntityList['entityListType']
    entity_type: EntityList['entityType']
    id?: string
    entityId?: string
    label: EntityList['label']
    entity_list_folder_id?: EntityList['entityListFolderId']
  }
}

export type CreateSessionFromListApiResponse =
  /** status 200 Successful Response */ SessionFromListResponse
export type CreateSessionFromListApiArg = {
  projectName: string
  addonVersion: string
  sessionFromListRequest: SessionFromListRequest
}
export type SessionFromListRequest = {
  /** Entity list ID to create the session from */
  listId: string
  /** Optional session ID for the new session */
  sessionId?: string
  /** Name/label for the review session */
  label?: string
}
export type SessionFromListResponse = {
  /** ID of the created review session */
  sessionId: string
  /** Name/label of the created review session */
  label: string
}
