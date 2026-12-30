import { uniqBy } from 'lodash'
import type {
  ActivityFragmentFragment,
  GetEntitiesChecklistsQuery,
  PageInfo,
} from '@shared/api/generated'
import type { ChecklistCount, FeedActivity, FeedActivityData } from '../types'
import {
  BaseTypes,
  EntityTooltipQuery,
  FolderTypes,
  TaskTypes,
  VersionTypes,
  WorkfileTypes,
} from '../activityQueries'

// Helper function to get a nested property of an object using a string path
const getNestedProperty = <T extends Record<string, any>, R = any>(
  obj: T,
  path: string,
): R | undefined =>
  path.split('.').reduce<any>((o, p) => (o && o[p] !== undefined ? o[p] : undefined), obj)

// Helper function to delete a nested property of an object using a string path
const deleteNestedProperty = <T extends Record<string, any>>(obj: T, path: string): void => {
  const pathParts = path.split('.')
  const lastPart = pathParts.pop()
  const target = pathParts.reduce<any>((o, p) => (o && o[p] !== undefined ? o[p] : undefined), obj)
  if (target && lastPart) {
    delete target[lastPart]
  }
}

function remapNestedProperties<T extends Record<string, any>>(
  object: T,
  remappingItems: Record<string, string>,
): T {
  const transformedObject = { ...object }

  for (const [key, newKey] of Object.entries(remappingItems)) {
    const value = getNestedProperty(transformedObject, key)
    if (value !== undefined) {
      // Get deeply nested value from key using "." notation
      // @ts-expect-error
      transformedObject[newKey] = value
      // Delete the old key from the object
      deleteNestedProperty(transformedObject, key)
    }
  }

  return transformedObject
}

export type ActivitiesResult = { activities: FeedActivity[]; pageInfo: PageInfo }

type TransFormActivityData = (
  edges: { node: ActivityFragmentFragment }[],
  pageInfo: PageInfo,
) => ActivitiesResult

// we flatten the activity object a little bit
export const transformActivityData: TransFormActivityData = (edges = [], pageInfo) => {
  const activities: FeedActivity[] = []

  // loop over each activity and remap the nested properties
  edges.forEach((edge) => {
    // remapping keys are the fields path in the object
    // and the values are the new keys to assign the values to
    const data = edge.node

    if (!data) {
      return
    }

    const activityNode = data

    // remapping of nested properties to flat properties
    const remappingItems = {
      'author.name': 'authorName',
      'author.attrib.fullName': 'authorFullName',
      'author.attrib.avatarUrl': 'authorAvatarUrl',
    }

    const transformedActivity = remapNestedProperties(
      activityNode,
      remappingItems,
    ) as unknown as FeedActivity

    // parse activityData if it's a JSON string
    if (typeof activityNode.activityData === 'string') {
      try {
        transformedActivity.activityData = JSON.parse(activityNode.activityData) as FeedActivityData
      } catch (e) {
        console.error('Error parsing JSON field activityData', activityNode.activityData)
      }
    }

    activities.push(transformedActivity)
  })

  // when there are no activities and hasPreviousPage is false, add an "createdAt" activity as the last activity
  // if (pageInfo.hasPreviousPage === false) {
  //   activities.push({ hasPreviousPage: false, activityType: 'end', activityId: 'end' })
  // }

  return { activities, pageInfo }
}

export type EntityTooltip = {
  id: string
  name: string
  title: string
  type: string
  subTitle: string
  status?: string
  thumbnailId?: string
  thumbnailHash?: string
  updatedAt?: string
  taskType?: string
  folderType?: string
  productType?: string
  users?: { name: string; avatarUrl: string }[]
  path?: string
}
type TransformTaskTooltip = (data: BaseTypes & TaskTypes) => EntityTooltip

const transformTaskTooltip: TransformTaskTooltip = (data) => {
  const {
    id,
    label,
    name,
    status,
    thumbnailId,
    thumbnailHash,
    assignees,
    taskType,
    updatedAt,
    folder,
  } = data || {}
  const tooltip = {
    id,
    name,
    title: label || name,
    type: 'task',
    subTitle: folder?.label || folder?.name || '',
    status,
    thumbnailId,
    thumbnailHash,
    updatedAt,
    taskType,
    users: assignees?.map((name) => ({ name, avatarUrl: `/api/users/${name}/avatar` })) || [],
    path: folder?.path.split('/').splice(-2, 1).join(''),
  }

  return tooltip
}

type TransformVersionTooltip = (data: BaseTypes & VersionTypes) => EntityTooltip

const transformVersionTooltip: TransformVersionTooltip = (data) => {
  const { id, name, status, thumbnailId, author, updatedAt, product } = data
  const tooltip = {
    id,
    type: 'version',
    name: name,
    title: name,
    subTitle: product?.name || '',
    status,
    thumbnailId,
    updatedAt,
    users: [{ name: author || '', avatarUrl: `/api/users/${author}/avatar` }],
    productType: product?.productType,
    path: product?.folder?.path?.split('/').pop(),
  }

  return tooltip
}

type TransformFolderTooltip = (data: BaseTypes & FolderTypes) => EntityTooltip

const transformFolderTooltip: TransformFolderTooltip = (data) => {
  const { id, name, label, status, thumbnailId, thumbnailHash, updatedAt, folderType, parents } =
    data || {}

  return {
    id,
    name,
    title: label || name,
    type: 'folder',
    subTitle: parents?.[parents.length - 1] || '',
    status,
    thumbnailId,
    thumbnailHash,
    updatedAt,
    folderType,
    users: [],
    path: parents?.[parents.length - 2],
  }
}

type TransformWorkfileTooltip = (data: BaseTypes & WorkfileTypes) => EntityTooltip

const transformWorkfileTooltip: TransformWorkfileTooltip = (data) => {
  const { id, name, status, thumbnailId, thumbnailHash, updatedAt, task } = data || {}

  return {
    id,
    name,
    title: name,
    type: 'workfile',
    subTitle: task?.label || task?.name || '',
    status,
    thumbnailId,
    thumbnailHash,
    updatedAt,
    taskType: task?.taskType,
    users: [],
    path: task?.folder?.path?.split('/').pop(),
  }
}

// different types have different tooltip data, we need to create a single data model
export const transformTooltipData = (data: EntityTooltipQuery['data']['project'], type: string) => {
  switch (type) {
    case 'task':
      // @ts-ignore
      return transformTaskTooltip(data.task)
    case 'version':
      // @ts-ignore
      return transformVersionTooltip(data.version)
    case 'folder':
      // @ts-ignore
      return transformFolderTooltip(data.folder)
    case 'workfile':
      // @ts-ignore
      return transformWorkfileTooltip(data.workfile)
    default:
      return {}
  }
}

type CountCheckLists = (data: GetEntitiesChecklistsQuery) => ChecklistCount

export const countChecklists: CountCheckLists = (data) => {
  // an activity comes once per entity it references (a task's comment for each of its versions)
  const activities = uniqBy(
    data?.project?.activities?.edges?.map((edge) => edge?.node),
    'activityId',
  )
  // get all bodies from each activity
  const bodies = activities.map((a) => a.body)
  const ids = activities.map((a) => a.activityId)

  // count how many checklists are in each body

  // count unchecked * [ ] items
  const unChecked = bodies.reduce((acc, body) => {
    if (!body) return acc
    const matches = body.match(/\*\s\[\s\]/g)
    return acc + (matches ? matches.length : 0)
  }, 0)

  // count checked * [x] items
  const checked = bodies.reduce((acc, body) => {
    if (!body) return acc
    const matches = body.match(/\*\s\[x\]/g)
    return acc + (matches ? matches.length : 0)
  }, 0)

  return { total: unChecked + checked, checked, unChecked, ids }
}

type Task = { id: string }

export const taskProvideTags = (result: Task[], type = 'task', entityType = 'task') =>
  result?.length
    ? [
        ...result.map(({ id }: Task) => ({ type, id })),
        { type, id: entityType.toUpperCase() + 'S' },
        {
          type: `kanBan${entityType.charAt(0).toUpperCase() + entityType.slice(1)}`,
          id: entityType.toUpperCase() + 'S',
        },
      ]
    : [{ type, id: entityType.toUpperCase() + 'S' }]

export const filterKey = (filter: any): string => {
  if (typeof filter === 'string') return filter
  try {
    return JSON.stringify(filter) ?? ''
  } catch {
    return ''
  }
}

/**
 * Shared helper to generate activity tags for both standard and infinite queries.
 */
export const provideSharedActivityTags = (
  result: { activities?: any[]; pages?: Array<{ activities: any[] }> } | undefined,
  _error: unknown,
  // Widened type signatures to allow string[] | string | null | undefined
  arg: {
    entityIds?: string | string[] | null
    activityTypes?: string | string[] | null
    filter?: any
  },
) => {
  if (!result) {
    return [{ type: 'activity' as const, id: 'LIST' }]
  }

  const { entityIds, activityTypes, filter } = arg

  // Helper now safely skips null/undefined values
  const normalizeIds = (ids: unknown): string[] =>
    (Array.isArray(ids) ? ids : [ids]).filter(Boolean) as string[]

  const cleanEntityIds = normalizeIds(entityIds)
  const cleanActivityTypes = normalizeIds(activityTypes)

  const activities = result.pages
    ? result.pages.flatMap((page) => page.activities)
    : result.activities || []

  return [
    // Individual Activity Tags
    ...activities.map((a) => ({ type: 'activity' as const, id: a.activityId })),
    { type: 'activity' as const, id: 'LIST' },

    // Base Entity Activity Tags
    ...cleanEntityIds.map((id) => ({ type: 'entityActivities' as const, id })),
    { type: 'entityActivities' as const, id: 'LIST' },

    // Activity Type Tags
    ...cleanActivityTypes.map((type) => ({ type: 'entityActivities' as const, id: type })),

    // Filtered Entity Activity Tags
    ...cleanEntityIds.map((id) => ({
      type: 'entityActivities' as const,
      id: `${id}-${filterKey(filter)}`,
    })),

    // Published Version Tags
    ...activities
      .filter((a) => a.activityType === 'version.publish')
      .map((a) => ({
        type: 'entityActivities' as const,
        id: `version.publish-${a.origin.id}`,
      })),
  ]
}

export const filterActivityTypes: Record<string, string[]> = {
  activity: [
    'comment',
    'version.publish',
    'status.change',
    'assignee.add',
    'assignee.remove',
    'version.review',
    'attrib.change',
    'tags.change',
    'subtype.change',
  ],
  comments: ['comment'],
  versions: ['version.publish'],
  updates: [
    'status.change',
    'assignee.add',
    'assignee.remove',
    'attrib.change',
    'tags.change',
    'subtype.change',
  ],
  checklists: ['checklist'],
}

export const getFilterActivityTypes = (filter: any): string[] | null => {
  // If it's a string, it's one of the legacy pre-set filters
  if (typeof filter === 'string') {
    if (filter in filterActivityTypes) {
      return filterActivityTypes[filter]
    }
    return null
  }

  // Handle QueryFilter object
  if (filter && typeof filter === 'object' && filter.conditions) {
    const activeTypes: string[] = []
    let hasExplicitTypeFilter = false

    filter.conditions.forEach((condition: any) => {
      // Check if it's a simple condition for one of our known activity types
      if (condition && condition.key && condition.value === true) {
        if (condition.key in filterActivityTypes) {
          activeTypes.push(...filterActivityTypes[condition.key])
          hasExplicitTypeFilter = true
        }
      }
    })

    // If no specific activity type filters are selected, return "activity" (all)
    if (!hasExplicitTypeFilter) {
      return filterActivityTypes.activity
    }

    // Return unique set of activity types
    return Array.from(new Set(activeTypes))
  }

  // fallback to all activity
  return filterActivityTypes.activity
}
