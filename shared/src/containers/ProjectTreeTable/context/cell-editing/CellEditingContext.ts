import { createContext, useContext } from 'react'
import { CellId } from '../../utils/cellUtils'
import { EntityUpdate, InheritFromParent } from '../../hooks/useUpdateTableData'
import { UseHistoryReturn } from '../../hooks/useHistory'

export interface CellEditingContextType {
  editingCellId: CellId | null
  setEditingCellId: (id: CellId | null) => void
  isEditing: (id: CellId) => boolean
  // confirmed: the caller already asked with confirmEdits
  updateEntities: (
    entities: EntityUpdate[],
    pushHistory?: boolean,
    confirmed?: boolean,
  ) => Promise<void>
  // admins confirm edits of a version's built-in attributes, once per batch
  confirmEdits: (entities: EntityUpdate[]) => Promise<boolean>
  inheritFromParent: InheritFromParent
  // Add history functions to context
  history: UseHistoryReturn
  undo: () => Promise<void>
  redo: () => Promise<void>
  // Draft persistence for editing content across unmount/remount cycles
  getEditingDraft: () => string | null
  setEditingDraft: (value: string | null) => void
}

export const CellEditingContext = createContext<CellEditingContextType | undefined>(undefined)

export const useCellEditing = (): CellEditingContextType => {
  const context = useContext(CellEditingContext)
  if (context === undefined) {
    throw new Error('useCellEditing must be used within a CellEditingProvider')
  }
  return context
}

/** Like useCellEditing, but returns undefined outside of a CellEditingProvider. */
export const useOptionalCellEditing = (): CellEditingContextType | undefined =>
  useContext(CellEditingContext)
