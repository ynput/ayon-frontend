import { useCallback, useMemo, useRef, useState, ReactNode } from 'react'
import { lazyComponent } from '@shared/util/lazyComponent'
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

export type DeleteEntitiesRequest = {
  entities: DeletableEntity[]
  options?: DeleteEntitiesOptions
  // settles the promise `deleteEntities` returned
  onPrepared: () => void
}

// the checks, dialogs and requests load with the first delete: they need the overview's API,
// which most pages don't use
const DeleteEntitiesFlow = lazyComponent(() =>
  import('./DeleteEntitiesFlow').then((m) => m.DeleteEntitiesFlow),
)

export const DeleteEntitiesProvider = ({ children }: { children: ReactNode }) => {
  const [request, setRequest] = useState<DeleteEntitiesRequest | null>(null)
  const settleRequest = useRef(() => {})

  const deleteEntities = useCallback<DeleteEntitiesContextValue['deleteEntities']>(
    (entities, options) =>
      new Promise((resolve) => {
        // this one takes the place of a request whose dialog has not opened yet
        settleRequest.current()
        settleRequest.current = resolve
        setRequest({ entities, options, onPrepared: resolve })
      }),
    [],
  )

  const value = useMemo(() => ({ deleteEntities }), [deleteEntities])

  return (
    <DeleteEntitiesContext.Provider value={value}>
      {children}
      {request && <DeleteEntitiesFlow request={request} />}
    </DeleteEntitiesContext.Provider>
  )
}
