import { foldersQueries } from '../folders'
import { detailsPanelQueries } from '../entities/getEntityPanel'
import { operationsApi } from '@shared/api/generated'
import { entityListsQueriesGql } from '../entityLists/updateLists'
import type {
  OperationsResponseModel,
  OperationModel,
  OperationsApiArg,
} from '@shared/api/generated'
import getOverviewApi from './getOverview'
import { patchDetailsPanelEntity } from '../entities'
import { RootState } from '@reduxjs/toolkit/query'
import { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit'
import type { EditorTaskNode } from '@shared/containers/ProjectTreeTable/types/table'
import { getUpdatedEntityIds } from './filterRefetchUtils'
import {
  refetchTasksForCacheEntry,
  refetchOverviewTasksForCacheEntry,
} from './refetchFilteredEntities'
import { patchParentEntitiesInVersions, patchVersions } from './patchVersions'
import { patchProducts } from './patchProducts'
import { patchListItemEntityValues } from '../entityLists/listItemValues'
import { normalizeQueryError } from '@shared/api/base/queryError'
// these operations are dedicated to the overview page
// this mean cache updates are custom for the overview page here

// Helper function to update entities with operation data
const updateEntityWithOperation = (entity: any, operationData: any) => {
  // Update top-level properties directly
  Object.keys(operationData).forEach((key) => {
    if (key === 'attrib' || key === 'links' || key === 'deleteLinks') return
    entity[key] = operationData[key]
  })

  // Handle attrib merging
  if (operationData.attrib) {
    entity.attrib = {
      ...entity.attrib,
      ...operationData.attrib,
    }
  }

  // Handle links merging
  if (operationData.links) {
    const existingLinks = entity.links || []
    const newLinks = operationData.links || []

    // Ensure links structure exists
    if (!entity.links) entity.links = []

    // Process links directly
    entity.links = [...existingLinks]

    newLinks.forEach((newLink: any) => {
      const existingIndex = entity.links.findIndex((link: any) => link.id === newLink.id)

      if (existingIndex !== -1) {
        entity.links[existingIndex] = { ...entity.links[existingIndex], ...newLink }
      } else {
        entity.links.push(newLink)
      }
    })
  }

  // Handle links deletion
  if (operationData.deleteLinks) {
    const linksToDelete = operationData.deleteLinks || []

    // Ensure links structure exists
    if (!entity.links) entity.links = []

    // Remove links by ID
    linksToDelete.forEach((linkId: string) => {
      entity.links = entity.links.filter((link: any) => link.id !== linkId)
    })
  }
}

const getOverviewTaskTags = (tasks: Pick<OperationModel, 'entityId' | 'data'>[]) => {
  return [
    { type: 'overviewTask', id: 'LIST' },
    ...tasks.map((op) => ({ type: 'overviewTask', id: op.entityId })),
    // we also add the projectName so that tasks that do not exist in the cache can still invalidate
    ...tasks
      .filter((op) => op.data?.projectName)
      .map((op) => ({
        type: 'overviewTask',
        id: op.data?.projectName,
      })),
  ]
}

const getOverviewFolderTags = (folders: Pick<OperationModel, 'entityId' | 'data'>[]) => {
  return [
    ...folders.map((op) => ({ type: 'folder', id: op.entityId })),
    // we also add the projectName so that tasks that do not exist in the cache can still invalidate
    ...folders
      .filter((op) => op.data?.projectName)
      .map((op) => ({
        type: 'folder',
        id: op.data?.projectName,
      })),
  ]
}

export type PatchOperation = Pick<OperationModel, 'entityId' | 'entityType' | 'data'> & {
  type?: OperationModel['type']
}

// Helper function to create a patch operation for deleting links
export const createLinkDeletionPatch = (
  entityId: string,
  entityType: OperationModel['entityType'],
  linkIds: string[],
): PatchOperation => {
  return {
    entityId,
    entityType,
    type: 'update',
    data: { deleteLinks: linkIds },
  }
}

// Utility function to delete specific links by ID from entities
export const deleteLinksFromEntities = (
  entities: { entityId: string; entityType: OperationModel['entityType'] }[],
  linkIds: string[],
): PatchOperation[] => {
  return entities.map((entity) =>
    createLinkDeletionPatch(entity.entityId, entity.entityType, linkIds),
  )
}

// Generic helper function to patch entities based on their type
export const patchOverviewEntities = (
  entities: PatchOperation[],
  {
    state,
    dispatch,
  }: {
    state: RootState<any, any, 'restApi'>
    dispatch: ThunkDispatch<any, any, UnknownAction>
  },
  patches?: any[],
) => {
  // Group entities by type
  const entitiesByType = entities.reduce((acc, entity) => {
    if (!acc[entity.entityType]) {
      acc[entity.entityType] = []
    }
    acc[entity.entityType].push(entity)
    return acc
  }, {} as Record<string, PatchOperation[]>)

  // Patch each entity type using the appropriate function
  if (entitiesByType.task) {
    patchOverviewTasks(entitiesByType.task, { state, dispatch }, patches)
  }
  if (entitiesByType.folder) {
    patchOverviewFolders(entitiesByType.folder, { state, dispatch }, patches)
  }
  // Add more entity types as needed
  // if (entitiesByType.product) { ... }
  // if (entitiesByType.version) { ... }
  // etc.
}

export const patchOverviewTasks = (
  tasks: PatchOperation[],
  {
    state,
    dispatch,
  }: {
    state: RootState<any, any, 'restApi'>
    dispatch: ThunkDispatch<any, any, UnknownAction>
  },
  patches?: any[],
) => {
  const tags = getOverviewTaskTags(tasks)
  const taskEntries = getOverviewApi.util.selectInvalidatedBy(state, tags)

  const deleteIds = new Set(
    tasks.filter((op) => op.type === 'delete' && op.entityId).map((op) => op.entityId),
  )
  const removeDeletedTasks = (tasksArrayDraft: EditorTaskNode[]) => {
    for (let i = tasksArrayDraft.length - 1; i >= 0; i--) {
      if (deleteIds.has(tasksArrayDraft[i].id)) tasksArrayDraft.splice(i, 1)
    }
  }

  for (const entry of taskEntries) {
    if (entry.endpointName === 'getTasksListInfinite') {
      // patch getTasksListInfinite
      const tasksPatch = dispatch(
        getOverviewApi.util.updateQueryData('getTasksListInfinite', entry.originalArgs, (draft) => {
          // Apply each change to matching tasks in all pages
          for (const taskOperation of tasks) {
            if (taskOperation.type === 'create' && taskOperation.data) {
              // push operation data to first page
              // @ts-expect-error
              draft.pages[0].tasks.push(taskOperation.data)
            } else if (taskOperation.type !== 'delete') {
              // Iterate through all pages in the infinite query
              for (const page of draft.pages) {
                // TODO: task is not found here, why?
                const task = page.tasks.find((task) => task.id === taskOperation.entityId)
                if (task) {
                  updateEntityWithOperation(task, taskOperation.data)
                }
              }
            }
          }
          // optimistically remove deleted tasks
          if (deleteIds.size > 0) {
            for (const page of draft.pages) {
              removeDeletedTasks(page.tasks)
            }
          }
        }),
      )

      // add the patch to the list of patches
      patches?.push(tasksPatch)
    } else {
      // this updates the main overview cache task
      // it also updates any GetTasksByParent caches
      const tasksPatch = dispatch(
        getOverviewApi.util.updateQueryData(
          entry.endpointName as 'getOverviewTasksByFolders' | 'GetTasksList',
          entry.originalArgs,
          (draft) => {
            const applyToDraft = (patchTask: (tasksArrayDraft: EditorTaskNode[]) => void) => {
              // Check if draft is an array or an object with a tasks property
              if (Array.isArray(draft)) {
                patchTask(draft)
              } else if (draft.tasks && Array.isArray(draft.tasks)) {
                // Handle object with tasks array case (like in GetTasksList)
                patchTask(draft.tasks)
              }
            }

            // Apply each change to matching tasks in the cache
            for (const taskOperation of tasks) {
              if (
                taskOperation.type === 'create' &&
                taskOperation.data &&
                entry.originalArgs.parentIds?.includes(taskOperation.data.folderId)
              ) {
                applyToDraft((tasksArrayDraft) => {
                  // @ts-expect-error
                  tasksArrayDraft.push(taskOperation.data)
                })
              } else if (taskOperation.type !== 'delete') {
                applyToDraft((tasksArrayDraft) => {
                  const task = tasksArrayDraft.find((task) => task.id === taskOperation.entityId)
                  if (task) {
                    updateEntityWithOperation(task, taskOperation.data)
                  }
                })
              }
            }
            // optimistically remove deleted tasks
            if (deleteIds.size > 0) {
              applyToDraft(removeDeletedTasks)
            }
          },
        ),
      )
      // add the patch to the list of patches
      patches?.push(tasksPatch)
    }
  }
}

// Debounced, per-project invalidation of the footer stats caches after entity ops.
type StatsTagType =
  | 'folderColumnStats'
  | 'taskColumnStats'
  | 'productColumnStats'
  | 'versionColumnStats'
  | 'entityListItemsColumnStats'
const statsRefetchTimers = new Map<string, ReturnType<typeof setTimeout>>()
const scheduleStatsRefetch = (
  dispatch: ThunkDispatch<any, any, UnknownAction>,
  projectName: string,
  tagTypes: StatsTagType[],
) => {
  const key = `${projectName}:${tagTypes.join()}`
  const existing = statsRefetchTimers.get(key)
  if (existing) clearTimeout(existing)
  statsRefetchTimers.set(
    key,
    setTimeout(() => {
      statsRefetchTimers.delete(key)
      dispatch(
        getOverviewApi.util.invalidateTags(tagTypes.map((type) => ({ type, id: projectName }))),
      )
    }, 500),
  )
}

export const patchOverviewFolders = (
  folders: PatchOperation[],
  {
    state,
    dispatch,
  }: {
    state: RootState<any, any, 'restApi'>
    dispatch: ThunkDispatch<any, any, UnknownAction>
  },
  patches?: any[],
) => {
  const folderEntries = foldersQueries.util
    .selectInvalidatedBy(state, getOverviewFolderTags(folders))
    .filter((entry) => entry.endpointName === 'getFolderList')

  const deleteIds = new Set(
    folders.filter((op) => op.type === 'delete' && op.entityId).map((op) => op.entityId),
  )

  for (const entry of folderEntries) {
    const folderPatch = dispatch(
      foldersQueries.util.updateQueryData(
        entry.endpointName as 'getFolderList',
        entry.originalArgs,
        (draft) => {
          // Create a Map for O(1) folder lookups
          const folderMap = new Map()
          draft.folders.forEach((folder) => {
            folderMap.set(folder.id, folder)
          })

          for (const folderOperation of folders) {
            if (folderOperation.type === 'create' && folderOperation.data) {
              // push operation data to first page
              // @ts-expect-error
              draft.folders.push(folderOperation.data)
            } else if (folderOperation.type !== 'delete') {
              const folder = folderMap.get(folderOperation.entityId)

              if (folder) {
                updateEntityWithOperation(folder, folderOperation.data)
              }
            }
          }

          // optimistically remove deleted folders
          if (deleteIds.size > 0) {
            for (let i = draft.folders.length - 1; i >= 0; i--) {
              if (deleteIds.has(draft.folders[i].id)) draft.folders.splice(i, 1)
            }
          }
        },
      ),
    )
    //   add the patch to the list of patches
    patches?.push(folderPatch)
  }
}

export const patchListItems = (
  entities: PatchOperation[],
  {
    state,
    dispatch,
  }: {
    state: RootState<any, any, 'restApi'>
    dispatch: ThunkDispatch<any, any, UnknownAction>
  },
  patches?: any[],
) => {
  const tags = entities.map((op) => ({ type: 'entityListItem', id: op.entityId }))
  const entries = entityListsQueriesGql.util.selectInvalidatedBy(state, tags)

  const deleteIds = new Set(
    entities.filter((op) => op.type === 'delete' && op.entityId).map((op) => op.entityId),
  )

  for (const entry of entries) {
    if (entry.endpointName === 'getListItemsInfinite') {
      const listItemsPatch = dispatch(
        entityListsQueriesGql.util.updateQueryData(
          'getListItemsInfinite',
          entry.originalArgs,
          (draft) => {
            // Apply each change to matching tasks in all pages
            for (const listOperation of entities) {
              if (listOperation.type === 'update' && listOperation.data) {
                // Iterate through all pages in the infinite query
                for (const page of draft.pages) {
                  const item = page.items.find((item) => item.entityId === listOperation.entityId)
                  if (item) {
                    const { attrib, ...fields } = listOperation.data
                    updateEntityWithOperation(item, fields)
                    patchListItemEntityValues(item, attrib)
                  }
                }
              }
            }
            // optimistically remove items whose entity is being deleted
            if (deleteIds.size > 0) {
              for (const page of draft.pages) {
                for (let i = page.items.length - 1; i >= 0; i--) {
                  if (deleteIds.has(page.items[i].entityId)) page.items.splice(i, 1)
                }
              }
            }
          },
        ),
      )

      // add the patch to the list of patches
      patches?.push(listItemsPatch)
    }
  }
}

const splitByOpType = (operations: OperationModel[]) => {
  return operations.reduce(
    (acc: Record<OperationModel['type'], OperationModel[]>, operation) => {
      acc[operation.type].push(operation)
      return acc
    },
    {
      create: [],
      update: [],
      delete: [],
    },
  )
}

const operationsEnhanced = operationsApi.enhanceEndpoints({
  endpoints: {
    operations: {},
  },
})

// enhance the argument type to include some extra fields
interface UpdateOverviewEntitiesArg extends OperationsApiArg {
  patchOperations?: PatchOperation[] // extra entities to patch
}

const operationsApiEnhancedInjected = operationsEnhanced.injectEndpoints({
  endpoints: (build) => ({
    updateOverviewEntities: build.mutation<
      OperationsResponseModel | undefined,
      UpdateOverviewEntitiesArg
    >({
      async queryFn(arg, { dispatch }) {
        try {
          const result = await dispatch(operationsEnhanced.endpoints.operations.initiate(arg))

          // Check if the network request itself failed (offline, timeout, etc.)
          if (result.error) {
            return { error: normalizeQueryError(result.error) }
          }

          const data = result.data
          // check for any errors in the result
          const uniqueErrors = new Set()
          const uniqueErrorCodes = new Set()
          for (const op of data?.operations || []) {
            if (op.success === false && op.detail) {
              if (!uniqueErrors.has(op.detail)) {
                uniqueErrors.add(op.detail)
              }
              if (!uniqueErrorCodes.has(op.errorCode)) {
                uniqueErrorCodes.add(op.errorCode)
              }
            }
          }

          if (uniqueErrors.size > 0) {
            const detail = Array.from(uniqueErrors).join(', ')
            return {
              error: normalizeQueryError({
                status: 400,
                data: {
                  code: 400,
                  detail,
                  errorCodes: Array.from(uniqueErrorCodes),
                },
              }),
            }
          } else {
            return { data }
          }
        } catch (e: any) {
          console.error(e)
          return { error: normalizeQueryError(e) }
        }
      },
      async onQueryStarted(
        { operationsRequestModel, patchOperations = [], projectName },
        { dispatch, queryFulfilled, getState },
      ) {
        if (!operationsRequestModel.operations?.length) return
        const { operations } = operationsRequestModel
        // we need to split the operations by entity type
        const operationsByType = operations.reduce(
          (acc: Record<OperationModel['entityType'], OperationModel[]>, operation) => {
            acc[operation.entityType].push(operation)
            return acc
          },
          {
            task: [],
            folder: [],
            product: [],
            version: [],
            representation: [],
            workfile: [],
          },
        )

        // collect patches incase we need to undo them
        const state = getState()
        const patches: any[] = []

        // patch the overview tasks
        if (operationsByType.task?.length) {
          // split operations by operation type
          const { delete: deleteOps, update } = splitByOpType(operationsByType.task)
          // filter out updates that are in updateToPatch as we patch them later on
          const updatesToPatch = update.filter(
            (op) => !patchOperations.some((dep) => dep.entityId === op.entityId),
          )
          // update existing tasks and optimistically remove deleted ones
          // (deletes are reconciled via invalidatesTags once the request settles)
          patchOverviewTasks([...updatesToPatch, ...deleteOps], { state, dispatch }, patches)
        }

        // patch the overview folders (any other folders from foldersList)
        if (operationsByType.folder?.length) {
          // split operations by operation type
          const { delete: deleteOps, update } = splitByOpType(operationsByType.folder)
          // filter out updates that are in updateToPatch as we patch them later on
          const updatesToPatch = update.filter(
            (op) => !patchOperations.some((dep) => dep.entityId === op.entityId),
          )
          // update existing folders and optimistically remove deleted ones
          patchOverviewFolders([...updatesToPatch, ...deleteOps], { state, dispatch }, patches)
        }

        const patchExtraTasks = patchOperations.filter((op) => op.entityType === 'task')
        const patchExtraFolders = patchOperations.filter((op) => op.entityType === 'folder')

        if (patchExtraTasks.length) {
          // often used for updating inherited dependents
          patchOverviewTasks(patchExtraTasks, { state, dispatch }, patches)
        }

        if (patchExtraFolders.length) {
          // often used for updating inherited dependents
          patchOverviewFolders(patchExtraFolders, { state, dispatch }, patches)
        }

        patchParentEntitiesInVersions(
          [...operations, ...patchOperations],
          { state, dispatch },
          patches,
        )

        // patch the list items
        patchListItems([...operations, ...patchOperations], { state, dispatch }, patches)

        // patch versions
        if (operationsByType.version?.length) {
          patchVersions(operationsByType.version, { state, dispatch }, patches)
        }

        // patch products
        if (operationsByType.product?.length) {
          patchProducts(operationsByType.product, { state, dispatch }, patches)
        }

        // try to patch any details panels
        // first we patch the individual entities
        // then we patch the details panel cache
        const entityTags = operations.map((op) => ({
          id: op.entityId,
          type: op.entityType,
        }))
        const entitiesTags = entityTags.map((tag) => ({
          type: 'entities',
          id: tag.id,
        }))

        // invalidates the details panel cache so that it fetches all individual entities again (using it's updated cache)
        const invalidateEntryPanel = () =>
          dispatch(detailsPanelQueries.util.invalidateTags(entitiesTags))

        // the individual entities that are patched for the details panel
        // remember the details panel cache is made up of individual entity caches
        const detailsPanelEntityCaches = detailsPanelQueries.util.selectInvalidatedBy(
          state,
          entityTags,
        )

        // the cache for the whole details panel
        const detailsPanelEntitiesCaches = detailsPanelQueries.util.selectInvalidatedBy(
          state,
          entitiesTags,
        )

        for (const entry of detailsPanelEntitiesCaches) {
          if (entry.endpointName !== 'getEntitiesDetailsPanel') continue
          const entitiesDetailsResult = dispatch(
            detailsPanelQueries.util.updateQueryData(
              entry.endpointName as 'getEntitiesDetailsPanel',
              entry.originalArgs,
              (draft) => {
                for (const entity of draft) {
                  patchDetailsPanelEntity(operations, entity)
                }
              },
            ),
          )

          // add the patch to the list of patches
          patches.push(entitiesDetailsResult)
        }

        try {
          await queryFulfilled

          // Background refetch logic - runs after successful mutation
          // This ensures calculated attributes are up-to-date and entities are correctly filtered

          const taskOperations = operationsByType.task || []
          const folderOperations = operationsByType.folder || []
          const versionOperations = operationsByType.version || []
          const productOperations = operationsByType.product || []

          if (projectName) {
            if (taskOperations.length || folderOperations.length) {
              scheduleStatsRefetch(dispatch, projectName, [
                'folderColumnStats',
                'taskColumnStats',
                'entityListItemsColumnStats',
              ])
            }
            if (versionOperations.length || productOperations.length) {
              scheduleStatsRefetch(dispatch, projectName, [
                'productColumnStats',
                'versionColumnStats',
                'entityListItemsColumnStats',
              ])
            }
          }

          // Early exit if no operations
          if (taskOperations.length === 0 && folderOperations.length === 0) {
            return
          }

          // Extract updated entity IDs (always needed for refetch)
          // a created task has its id in its data only, and must be checked against the filters too
          const updatedTaskIds = getUpdatedEntityIds(
            taskOperations.map((op) => ({ entityId: op.entityId ?? op.data?.id })),
          )
          const updatedFolderIds = getUpdatedEntityIds(folderOperations)

          // Keep caches from before optimistic changes as well as any loaded meanwhile.
          // An optimistic delete can remove the task's tag from its original cache.
          const stateNow = getState()
          const overviewTaskTags = updatedTaskIds.map((id) => ({ type: 'overviewTask', id }))
          // a created task is in no cache's tags yet, but was added to every task list of the project
          if (projectName && taskOperations.some((op) => op.type === 'create')) {
            overviewTaskTags.push({ type: 'overviewTask', id: projectName })
          }
          const tasksListInfiniteEntries = new Map(
            [state, stateNow]
              .flatMap((snapshot) =>
                getOverviewApi.util.selectInvalidatedBy(snapshot, overviewTaskTags),
              )
              .filter((entry) => entry.endpointName === 'getTasksListInfinite')
              .map((entry) => [entry.queryCacheKey, entry]),
          )

          // Requirement: "refetch the full data for the specific entity/entities"
          // For each cache with its own filter, fetch entities and update that cache
          if (updatedTaskIds.length > 0 && projectName) {
            // Process getTasksListInfinite caches
            for (const entry of tasksListInfiniteEntries.values()) {
              await refetchTasksForCacheEntry({
                dispatch,
                projectName,
                updatedTaskIds,
                cacheEntry: entry,
              })
            }

            // Pending folder caches may not have task tags yet. Reconcile every view of
            // this project, including those where optimistic deletion removed the tag.
            const overviewTasksArgs = getOverviewApi.util
              .selectCachedArgsForQuery(getState(), 'getOverviewTasksByFolders')
              .filter((args) => args.projectName === projectName)

            for (const originalArgs of overviewTasksArgs) {
              await refetchOverviewTasksForCacheEntry({
                dispatch,
                projectName,
                updatedTaskIds,
                cacheEntry: { originalArgs },
              })
            }
          }

          // Always refetch folders if they were updated (for calculated attributes)
          // Not conditional on affectsFilter - requirement says "always refetch entities"
          // (deletes are reconciled via invalidatesTags)
          if (updatedFolderIds.length > 0 && projectName) {
            dispatch(foldersQueries.util.invalidateTags([{ type: 'folder', id: 'LIST' }]))
          }
        } catch (error) {
          // undo all patches if there is an error
          for (const patch of patches) {
            patch.undo()
          }

          if (detailsPanelEntityCaches.length) {
            // we invalidate the tags for the detailsPanelEntityCaches that were patched
            // invalidate the details panel cache
            invalidateEntryPanel()
          }
        }
      },
      invalidatesTags: (_r, _e, { operationsRequestModel, projectName }) => {
        type Tags = { id: string; type: string }[]
        const userDashboardTags: Tags = [{ type: 'kanban', id: 'project-' + projectName }],
          taskProgressTags: Tags = [],
          entityListItemTags: Tags = [],
          tasksFolderTags: Tags = [],
          deletedEntityTags: Tags = [],
          entityActivityTags: Tags = []

        let hasAttribOp = false
        const deletedTypes = new Set<string>()
        operationsRequestModel.operations?.forEach((op) => {
          const { entityId } = op
          if (entityId) {
            taskProgressTags.push({ type: 'progress', id: entityId })
            // Invalidate list item cache for this entity to trigger background refetch
            entityListItemTags.push({ type: 'entityListItem', id: entityId })
          } else {
            // new entity created, so we should invalidate everything
            taskProgressTags.push({ type: 'progress', id: 'LIST' })
          }
          if ((op.data as any)?.attrib) hasAttribOp = true
          // own-edit activity events are sender-filtered on the websocket, so refetch open feeds
          if (
            op.type === 'update' &&
            entityId &&
            ['status', 'attrib', 'tags', 'assignees', `${op.entityType}Type`].some(
              (key) => (op.data as any)?.[key] !== undefined,
            )
          ) {
            entityActivityTags.push({ type: 'entityActivities', id: entityId })
          }
          if (op.type === 'delete' && entityId) {
            deletedTypes.add(op.entityType)
            deletedEntityTags.push({ type: op.entityType, id: entityId })
            // details panels showing the deleted entity
            deletedEntityTags.push({ type: 'entities', id: entityId })
          }
        })

        if (hasAttribOp) {
          tasksFolderTags.push({ type: 'tasksFolder', id: projectName })
        }

        // Deleted rows are removed optimistically; only server-side descendants need a refetch
        // (folder -> folders/tasks/products/versions, product -> versions).
        const invalidateList = new Set<string>()
        if (deletedTypes.has('folder')) {
          ;['folder', 'task', 'product', 'version'].forEach((t) => invalidateList.add(t))
        }
        if (deletedTypes.has('product')) invalidateList.add('version')

        if (invalidateList.has('folder')) deletedEntityTags.push({ type: 'folder', id: 'LIST' })
        if (invalidateList.has('task')) {
          deletedEntityTags.push(
            { type: 'overviewTask', id: 'LIST' },
            { type: 'overviewTask', id: projectName },
          )
        }
        if (invalidateList.has('product')) deletedEntityTags.push({ type: 'product', id: 'LIST' })
        if (invalidateList.has('version')) deletedEntityTags.push({ type: 'version', id: 'LIST' })

        return [
          ...userDashboardTags,
          ...taskProgressTags,
          ...entityListItemTags,
          ...tasksFolderTags,
          ...deletedEntityTags,
          ...entityActivityTags,
        ]
      },
    }),
  }),
})

export const { useUpdateOverviewEntitiesMutation } = operationsApiEnhancedInjected
