import { useCallback, useMemo, useState, ReactNode } from 'react'
import { toast } from 'react-toastify'
import { getRequestErrorString } from '@shared/util'
import { getQueryErrorCodes } from '@shared/api/base/queryError'
import {
  useUpdateOverviewEntitiesMutation,
  useLazyGetFolderDeleteInfoQuery,
  useLazyGetMyProjectPermissionsQuery,
  type FolderDeleteInfo,
  type OperationModel,
} from '@shared/api'
import {
  DeleteConfirmPayload,
  DeleteEntitiesConfirmDialog,
} from '@shared/components/DeleteEntitiesConfirm/DeleteEntitiesConfirmDialog'
import {
  buildChildrenDetails,
  buildEntityLabel,
  buildExpectedCounts,
} from '@shared/components/DeleteEntitiesConfirm/DeleteConfirmContentHelpers'
import { DeleteEntitiesContext } from './DeleteEntitiesContextInstance'

export type DeletableEntityType =
  | 'folder'
  | 'task'
  | 'product'
  | 'version'
  | 'representation'
  | 'workfile'

export interface DeletableEntity {
  id: string
  entityType: DeletableEntityType
  name?: string
  label?: string | null
  projectName: string
  // parent references — used to drop descendants when an ancestor is also selected
  folderId?: string // task / product parent folder
  parentId?: string // folder parent folder
  // local fallbacks used when the folder delete-info fetch is unavailable
  hasChildren?: boolean
  taskNames?: string[]
}

export interface DeleteEntitiesOptions {
  onSuccess?: () => void
  // replaces the default "Are you sure…" line of the confirmation
  message?: string
}

export interface DeleteEntitiesContextValue {
  // resolves when the confirmation dialog opens, not when deletion finishes — use onSuccess
  deleteEntities: (entities: DeletableEntity[], options?: DeleteEntitiesOptions) => Promise<void>
}

// operations run sequentially on the server — delete children before their parents
const DELETE_OP_ORDER: DeletableEntityType[] = [
  'representation',
  'version',
  'workfile',
  'product',
  'task',
  'folder',
]
const FOLDER_WITH_CHILDREN_CODE = 'delete-folder-with-children'

type RecoverResult = 'recovered' | 'cancelled' | 'unhandled'

type PendingDelete = {
  payload: DeleteConfirmPayload
  accept: () => Promise<void>
  // 'recovered' — force delete ran, 'cancelled' — user declined it, 'unhandled' — force does not apply
  recover: (error: any) => Promise<RecoverResult>
}

type PendingForce = {
  payload: DeleteConfirmPayload
  resolve: (confirmed: boolean) => void
}

export const DeleteEntitiesProvider = ({ children }: { children: ReactNode }) => {
  const [operations] = useUpdateOverviewEntitiesMutation()
  const [fetchFolderDeleteInfo] = useLazyGetFolderDeleteInfoQuery()
  const [fetchProjectPermissions] = useLazyGetMyProjectPermissionsQuery()
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null)
  const [pendingForce, setPendingForce] = useState<PendingForce | null>(null)

  const confirmForce = useCallback(
    (payload: DeleteConfirmPayload) =>
      new Promise<boolean>((resolve) => setPendingForce({ payload, resolve })),
    [],
  )

  const deleteEntities = useCallback<DeleteEntitiesContextValue['deleteEntities']>(
    async (entities, options) => {
      if (!entities || entities.length === 0) {
        toast.error('No entities selected')
        return
      }

      // dedupe by id
      const seen = new Set<string>()
      const uniqueEntities = entities.filter((e) => {
        if (!e?.id || seen.has(e.id)) return false
        seen.add(e.id)
        return true
      })

      if (uniqueEntities.length === 0) {
        toast.error('No entities found')
        return
      }

      // drop descendants whose ancestor is also selected — avoids double-deletes / double-counts
      const selectedIdSet = new Set(uniqueEntities.map((e) => e.id))
      const topLevel = uniqueEntities.filter((e) => {
        if (e.entityType === 'folder' && e.parentId) return !selectedIdSet.has(e.parentId)
        if ((e.entityType === 'task' || e.entityType === 'product') && e.folderId) {
          return !selectedIdSet.has(e.folderId)
        }
        return true
      })

      // one batched operations request per project — caches are patched optimistically
      // by the mutation and rolled back automatically if the request fails
      const runOperationsDelete = async (entitiesToDelete: DeletableEntity[], force: boolean) => {
        if (entitiesToDelete.length === 0) return

        const byProject = new Map<string, DeletableEntity[]>()
        for (const e of entitiesToDelete) {
          const group = byProject.get(e.projectName) || []
          group.push(e)
          byProject.set(e.projectName, group)
        }

        await Promise.all(
          Array.from(byProject.entries()).map(([projectName, group]) => {
            const sorted = [...group].sort(
              (a, b) =>
                DELETE_OP_ORDER.indexOf(a.entityType) - DELETE_OP_ORDER.indexOf(b.entityType),
            )
            const ops: OperationModel[] = sorted.map((e) => ({
              type: 'delete',
              entityType: e.entityType,
              entityId: e.id,
              force,
            }))
            return operations({
              operationsRequestModel: { operations: ops },
              projectName,
            }).unwrap()
          }),
        )
      }

      const runDelete = async () => {
        try {
          await runOperationsDelete(topLevel, false)
          options?.onSuccess?.()
        } catch (error: any) {
          const message = getRequestErrorString(error) || 'Failed to delete entities'
          throw { message, ...error }
        }
      }

      // force only applies to folders — everything else either succeeded on the first
      // attempt or is deleted by the folder cascade
      const forceTargets = topLevel.filter(
        (e) => e.entityType === 'folder' || e.entityType === 'task',
      )
      const runForceDelete = () => runOperationsDelete(forceTargets, true)

      // provider sits above any project context, so read cached permissions on demand
      const canForceDelete = async () => {
        try {
          const perms = await fetchProjectPermissions(
            { projectName: topLevel[0].projectName },
            true,
          ).unwrap()
          return !!perms.project?.force_delete
        } catch {
          return true
        }
      }

      // fetch child counts for top-level folders (grouped per project) to show what else gets deleted
      const topLevelFolders = topLevel.filter((e) => e.entityType === 'folder')
      let folderInfo: FolderDeleteInfo[] = []
      if (topLevelFolders.length > 0) {
        const foldersByProject = new Map<string, DeletableEntity[]>()
        for (const f of topLevelFolders) {
          const group = foldersByProject.get(f.projectName) || []
          group.push(f)
          foldersByProject.set(f.projectName, group)
        }
        try {
          const infoLists = await Promise.all(
            Array.from(foldersByProject.entries()).map(([projectName, group]) =>
              fetchFolderDeleteInfo({
                projectName,
                folderIds: group.map((f) => f.id),
              }).unwrap(),
            ),
          )
          folderInfo = infoLists.flat()
        } catch (error) {
          console.warn('Failed to fetch folder delete info, falling back to local data', error)
        }
      }
      const childrenDetails = buildChildrenDetails(topLevelFolders, folderInfo)

      const entityLabel = buildEntityLabel(topLevel)
      const askManager =
        'Ask a manager to enable "Allow force delete folders" for your access group.'

      // only products block a plain folder delete (tasks and subfolders cascade)
      const foldersWithProducts = topLevelFolders.filter((f) =>
        folderInfo.some((info) => info.id === f.id && info.totalProductCount > 0),
      )
      if (foldersWithProducts.length > 0 && !(await canForceDelete())) {
        const blockedLabel = buildEntityLabel(foldersWithProducts)
        const verb = foldersWithProducts.length > 1 ? 'contain' : 'contains'
        const subject = blockedLabel.charAt(0).toUpperCase() + blockedLabel.slice(1)
        toast.error(`${subject} ${verb} products. ${askManager}`)
        return
      }

      // products cascade to their versions on the backend — warn about it
      const productCount = topLevel.filter((e) => e.entityType === 'product').length
      if (productCount > 0) {
        childrenDetails.push(
          productCount > 1
            ? 'Deleting these products also deletes all their versions'
            : 'Deleting this product also deletes all its versions',
        )
      }

      const single = topLevel.length === 1 ? topLevel[0] : undefined

      const next: PendingDelete = {
        payload: {
          entityLabel,
          childrenDetails,
          expectedCounts: buildExpectedCounts(topLevel, folderInfo),
          expectedName: single && (single.label || single.name || single.id),
          message: options?.message,
        },
        accept: runDelete,
        recover: async (error: any): Promise<RecoverResult> => {
          if (!getQueryErrorCodes(error).includes(FOLDER_WITH_CHILDREN_CODE)) return 'unhandled'
          if (!(await canForceDelete())) {
            throw {
              message: `Deleting ${entityLabel} needs force delete permission. ${askManager}`,
            }
          }
          const confirmed = await confirmForce({
            entityLabel,
            message: `Are you really sure you want to delete ${entityLabel} and all of its dependencies? This cannot be undone. (NOT RECOMMENDED)`,
            childrenDetails: [],
            expectedCounts: {},
            expectedName: 'force delete',
            deleteLabel: 'Force delete',
          })
          if (!confirmed) return 'cancelled'
          await runForceDelete()
          options?.onSuccess?.()
          return 'recovered'
        },
      }
      // never replace an open confirmation: a request that resolves late (e.g. a follow-up
      // after another delete) would take over its dialog and the values typed into it
      setPendingDelete((prev) => prev ?? next)
    },
    [operations, fetchFolderDeleteInfo, fetchProjectPermissions, confirmForce],
  )

  const handleConfirm = useCallback(async () => {
    if (!pendingDelete) return
    const { payload, accept, recover } = pendingDelete
    setPendingDelete(null)

    const label = payload.entityLabel
    const toastId = toast.loading(`Deleting ${label}...`, { autoClose: false })
    const succeed = () =>
      toast.update(toastId, {
        render: `${label} deleted`,
        type: 'success',
        autoClose: 5000,
        isLoading: false,
      })

    try {
      await accept()
      succeed()
    } catch (error: any) {
      // the first attempt failing is expected when a folder needs force — only toast
      // the error once we know force was declined or failed
      let failure = error
      try {
        const result = await recover(error)
        if (result === 'recovered') return succeed()
        if (result === 'cancelled') {
          return toast.update(toastId, {
            render: `${label} was not deleted`,
            type: 'info',
            autoClose: 5000,
            isLoading: false,
          })
        }
      } catch (forceError: any) {
        failure = forceError
      }

      const message =
        typeof failure === 'string'
          ? failure
          : failure?.message || failure?.error || `Error deleting ${label}`
      toast.update(toastId, {
        render: message,
        type: 'error',
        autoClose: 5000,
        isLoading: false,
      })
    }
  }, [pendingDelete])

  const value = useMemo(() => ({ deleteEntities }), [deleteEntities])

  return (
    <DeleteEntitiesContext.Provider value={value}>
      {children}
      {pendingDelete && (
        <DeleteEntitiesConfirmDialog
          payload={pendingDelete.payload}
          onConfirm={handleConfirm}
          onCancel={() => setPendingDelete(null)}
        />
      )}
      {pendingForce && (
        <DeleteEntitiesConfirmDialog
          payload={pendingForce.payload}
          onConfirm={() => {
            setPendingForce(null)
            pendingForce.resolve(true)
          }}
          onCancel={() => {
            setPendingForce(null)
            pendingForce.resolve(false)
          }}
        />
      )}
    </DeleteEntitiesContext.Provider>
  )
}
