import React, { useMemo, useState } from 'react'
import useGetFeedActivitiesData from '../../hooks/useGetFeedActivitiesData'
import { buildBackendFilter } from '../../helpers/buildBackendFilter'
import { getScopeEntities, type FeedScope } from '../../helpers/feedScopes'
import type { CommentTarget } from '../../hooks/useCommentMutations'

// Queries
import {
  useCreateEntityActivityMutation,
  useDeleteActivityMutation,
  useUpdateActivityMutation,
  useCreateReactionToActivityMutation,
  useDeleteReactionToActivityMutation,
  useGetActivityUsersQuery,
  useGetEntityMentionsQuery,
  useGetActivityCategoriesQuery,
  teamsApi,
  useGetEntitiesChecklistsQuery,
  useGetProductVersionIdsQuery,
} from '@shared/api'
import type { ActivityCategory, ChecklistCount, SuggestRequest, SuggestResponse } from '@shared/api'
import { ActivityUser } from '../../helpers/groupMinorActivities'
import { useDetailsPanelContext, type FeedFilter } from '@shared/context'
import { getFilterActivityTypes } from '@shared/api'
import { FeedContext } from './FeedContextInstance'

export const FEED_NEW_COMMENT = '__new__' as const

export type EditingState = null | typeof FEED_NEW_COMMENT | string

// Add type for the refTooltip
export interface RefTooltip {
  id: string | null
  type: string
  name: string
  label: string
  pos: {
    top: number
    left: number
  }
}

export type FeedContextProps = {
  children: React.ReactNode
  projectName: string
  entityType: string
  activityTypes?: string[] | null
  entities: any[]
  projectInfo: any
  scope: string
  userName: string
  userFullName: string

  // annotations
  annotations?: Record<string, any>
  removeAnnotation?: (id: string) => void
  exportAnnotationComposite?: (id: string) => Promise<Blob | null>
  // feedFilter - the current filter within the feed tab
  feedFilter?: FeedFilter
  setFeedFilter?: (filter: FeedFilter) => void
  // the open tab of a Feed with `scopeTabs`, kept by the caller
  feedScope?: FeedScope
  setFeedScope?: (scope: FeedScope) => void
}

export interface FeedContextType extends Omit<FeedContextProps, 'children'> {
  // local UI state
  editingId: EditingState
  setEditingId: (id: EditingState) => void
  // activities data props
  activitiesData: any[]
  isLoadingActivities: boolean
  isLoadingNew: boolean
  isLoadingNextPage: boolean
  hasNextPage: boolean
  loadNextPage?: () => Promise<any>
  // refTooltip state and functions
  refTooltip: RefTooltip | null
  setRefTooltip: (tooltip: RefTooltip | null) => void
  // query functions
  createEntityActivity: (args: any) => Promise<any>
  updateActivity: (args: any) => Promise<any>
  deleteActivity: (args: any) => Promise<any>
  createReaction: (args: any) => Promise<any>
  deleteReaction: (args: any) => Promise<any>
  isUpdatingActivity: boolean
  // users data
  users: ActivityUser[]
  isGuest: boolean
  // team membership for current user
  userTeamNames: string[]
  // mentions data
  mentionSuggestionsData: SuggestResponse
  // categories data
  categories: ActivityCategory[]
  // checklists count
  checklistCount: ChecklistCount | undefined
  feedFilter: FeedFilter
  setFeedFilter: (filter: FeedFilter) => void
  backendFilter: string | undefined
  searchText: string
  setSearchText: (text: string) => void
  // `entities` and `entityType` are those of the open scope
  feedScope: FeedScope
  setFeedScope: (scope: FeedScope) => void
  // the scopes the provider's entities have (a version may have no task)
  availableScopes: FeedScope[]
  scopeCommentTarget: CommentTarget | undefined
}

// The open scope of a Feed with `scopeTabs`, and what its feed shows. 'version', which it always is
// without the tabs, is the provider's own entities, whatever their type.
const useFeedScope = ({
  entities,
  entityType,
  projectName,
  annotations,
  ...props
}: Omit<FeedContextProps, 'children'>) => {
  const [internalScope, setInternalScope] = useState<FeedScope>('version')
  const selectedScope = props.feedScope ?? internalScope

  const parents = useMemo(() => getScopeEntities(entities, projectName), [entities, projectName])
  const availableScopes = useMemo(
    () =>
      (['version', 'product', 'folder', 'task'] as const).filter(
        // all of them until the entities load
        (scope) => scope === 'version' || !entities.length || parents[scope].length,
      ),
    [entities, parents],
  )
  // a version without a task shows itself, and the next one with a task its task again
  const feedScope = availableScopes.includes(selectedScope) ? selectedScope : 'version'

  // the server relates a version's activity to its folder and task, but not to its product: the
  // product's feed asks for every version's activity too
  const { data: productVersions } = useGetProductVersionIdsQuery(
    { projectName, productIds: parents.product.map((p) => p.id) },
    { skip: feedScope !== 'product' || !parents.product.length },
  )

  const scopeEntities = useMemo(() => {
    if (feedScope === 'version') return entities
    if (feedScope !== 'product') return parents[feedScope]
    const versions = productVersions?.project.versions.edges ?? []
    // versions first: mentions are suggested for the first entity, as a version
    return [...versions.map(({ node }) => ({ id: node.id, projectName })), ...parents.product]
  }, [feedScope, entities, parents, productVersions, projectName])

  return {
    feedScope,
    setFeedScope: props.setFeedScope ?? setInternalScope,
    availableScopes,
    entities: scopeEntities,
    entityType:
      feedScope === 'version' ? entityType : feedScope === 'product' ? 'version' : feedScope,
    // drawn on the version's frames
    annotations: feedScope === 'version' ? annotations : undefined,
    scopeCommentTarget:
      feedScope === 'product' ? { entityType: 'product', entities: parents.product } : undefined,
  }
}

export const FeedProvider = ({ children, ...providerProps }: FeedContextProps) => {
  const scoped = useFeedScope(providerProps)
  // everything below is about the open scope's entities
  const props = { ...providerProps, ...scoped }

  const { isGuest } = useDetailsPanelContext()
  const { data: users = [] } = useGetActivityUsersQuery({ projects: [props.projectName] })

  // Fetch teams with members to derive which teams the current user belongs to
  const { data: teams = [] } = teamsApi.useGetTeamsQuery(
    { projectName: props.projectName, showMembers: true },
    { skip: !props.projectName },
  )
  const userTeamNames = useMemo(
    () => teams.filter((t) => t.members?.some((m) => m.name === props.userName)).map((t) => t.name),
    [teams, props.userName],
  )

  const [feedFilterInternal, setFeedFilterInternal] = useState<FeedFilter>({
    operator: 'and',
    conditions: [],
  })

  const [searchText, setSearchText] = useState<string>('')

  // use props if provided, otherwise use local state
  const feedFilter = props.feedFilter ?? feedFilterInternal
  const setFeedFilter = props.setFeedFilter ?? setFeedFilterInternal

  const [editingId, setEditingId] = useState<EditingState>(null)
  const [refTooltip, setRefTooltip] = useState<RefTooltip | null>(null)

  //   queries
  const [createEntityActivityMutation, { isLoading: isLoadingCreate }] =
    useCreateEntityActivityMutation()
  const [updateActivityMutation, { isLoading: isLoadingUpdate }] = useUpdateActivityMutation()
  const [deleteActivityMutation, { isLoading: isLoadingDelete }] = useDeleteActivityMutation()
  const isUpdatingActivity = isLoadingCreate || isLoadingUpdate || isLoadingDelete

  const createEntityActivity: FeedContextType['createEntityActivity'] = async (args) =>
    await createEntityActivityMutation(args).unwrap()
  const updateActivity: FeedContextType['updateActivity'] = async (args) =>
    await updateActivityMutation(args).unwrap()
  const deleteActivity: FeedContextType['deleteActivity'] = async (args) =>
    await deleteActivityMutation(args).unwrap()

  const [createReactionToActivity] = useCreateReactionToActivityMutation()
  const [deleteReactionToActivity] = useDeleteReactionToActivityMutation()

  const createReaction: FeedContextType['createReaction'] = async (args) =>
    await createReactionToActivity(args).unwrap()
  const deleteReaction: FeedContextType['deleteReaction'] = async (args) =>
    await deleteReactionToActivity(args).unwrap()

  const activityTypes = getFilterActivityTypes(feedFilter)
  const backendFilter = useMemo(() => buildBackendFilter(feedFilter), [feedFilter])

  const activitiesDataProps = useGetFeedActivitiesData({
    entities: props.entities,
    filter: feedFilter,
    backendFilter,
    activityTypes: activityTypes,
    projectName: props.projectName,
    entityType: props.entityType,
  })

  // get all versions that can be mentioned
  const { data: mentionSuggestionsData = {} } = useGetEntityMentionsQuery(
    {
      suggestRequest: {
        entityType: props.entityType as SuggestRequest['entityType'],
        entityId: props.entities[0]?.id,
      },
      projectName: props.projectName,
    },
    { skip: !editingId },
  )

  // get comment categories for this project and user
  const { data: categories = [] } = useGetActivityCategoriesQuery({
    projectName: props.projectName,
  })

  // get checklists count
  const { data: checklistCount } = useGetEntitiesChecklistsQuery(
    {
      projectName: props.projectName,
      entityIds: props.entities.map((e) => e.id),
    },
    { skip: !props.projectName || !props.entities.length },
  )

  return (
    <FeedContext.Provider
      value={{
        ...props,
        ...activitiesDataProps,
        mentionSuggestionsData,
        categories,
        checklistCount,
        users,
        isUpdatingActivity,
        userTeamNames,
        refTooltip,
        activityTypes,
        feedFilter,
        setFeedFilter,
        backendFilter,
        searchText,
        setSearchText,
        isGuest,
        editingId,
        setEditingId,
        setRefTooltip,
        // Query functions
        createEntityActivity,
        updateActivity,
        deleteActivity,
        createReaction,
        deleteReaction,
      }}
    >
      {children}
    </FeedContext.Provider>
  )
}
