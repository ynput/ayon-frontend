import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isFromOtherTable } from '../../utils/tableOwnership'
import { CellId, getTypeDefaultValue, parseCellId, parseScopedColumnId } from '../../utils'
import useHistory from '../../hooks/useHistory'
import { useSelectionCellsContext } from '../selection-cells/SelectionCellsContext'
import useUpdateTableData, {
  EntityUpdate,
  InheritFromParent,
  InheritFromParentEntity,
} from '../../hooks/useUpdateTableData'
import { useProjectTableContext } from '../project-table/ProjectTableContextInstance'
import { useProjectContext } from '@shared/context'
import { useOptionalProjectFoldersContext } from '@shared/context/project-folders/ProjectFoldersContextInstance'
import { useUpdateSubtasksMutation } from '@shared/api'
import validateUpdateEntities from '../../utils/validateUpdateEntities'
import { toast } from 'react-toastify'
import { CellEditingContext, CellEditingContextType } from './CellEditingContext'
import { confirmProtectedAttribEdits } from '@shared/util'

type CellEditingProviderProps = {
  children: ReactNode
  // false when the edit is saved somewhere else (a list item), not on the entity's attribute
  writesEntityAttrib?: (attrib: string, meta?: Record<string, any>) => boolean
}

const alwaysWritesEntity = () => true

export const CellEditingProvider: React.FC<CellEditingProviderProps> = ({
  children,
  writesEntityAttrib = alwaysWritesEntity,
}) => {
  const [editingCellId, setEditingCellIdRaw] = useState<CellId | null>(null)

  // Ref-based draft storage to persist editing content across unmount/remount cycles
  const editingDraftRef = useRef<string | null>(null)
  const getEditingDraft = useCallback(() => editingDraftRef.current, [])
  const setEditingDraft = useCallback((value: string | null) => {
    editingDraftRef.current = value
  }, [])

  // Wrap setEditingCellId to clear draft synchronously (before next render reads it)
  const setEditingCellId = useCallback((id: CellId | null) => {
    editingDraftRef.current = null
    setEditingCellIdRaw(id)
  }, [])

  // Memoize these functions to prevent unnecessary re-renders
  const isEditing = useCallback((id: CellId) => id === editingCellId, [editingCellId])

  // Get history functions
  const history = useHistory()
  const {
    pushHistory,
    undo: undoHistory,
    redo: redoHistory,
    canUndo,
    canRedo,
    removeHistoryEntries,
  } = history

  const { selectedCells } = useSelectionCellsContext()
  const { updateEntities: updateOverviewEntities, inheritFromParent } = useUpdateTableData({
    pushHistory,
    removeHistoryEntries,
  })
  const { attribFields, getEntityById, getRowById, isRowReadOnly, tableId } =
    useProjectTableContext()
  const { projectName } = useProjectContext()
  const projectFolders = useOptionalProjectFoldersContext()
  const [updateSubtasks] = useUpdateSubtasksMutation()

  // Every edit (typing, multi-cell, paste, clear, undo) comes through here, so read-only rows
  // are dropped once for all of them
  const withoutReadOnlyRows = useCallback(
    <T extends { rowId: string }>(entities: T[]) => {
      const editable = entities.filter((entity) => !isRowReadOnly(entity.rowId))
      if (entities.length && !editable.length) toast.warn('These rows are read-only')
      return editable
    },
    [isRowReadOnly],
  )

  // a version's built-in attributes: admins get one warning per edit batch
  const confirmEdits = useCallback(
    async (updates: EntityUpdate[], inherits: InheritFromParentEntity[] = []) =>
      confirmProtectedAttribEdits(
        [
          ...updates
            .filter((update) => update.isAttrib && writesEntityAttrib(update.field, update.meta))
            .map((update) => ({
              entityType: update.type,
              entityId: update.id,
              attrib: update.field,
            })),
          ...inherits.flatMap((entity) =>
            entity.attribs
              .filter((attrib) => writesEntityAttrib(attrib, entity.meta))
              .map((attrib) => ({
                entityType: entity.entityType,
                entityId: entity.entityId,
                attrib,
              })),
          ),
        ],
        attribFields,
      ),
    [writesEntityAttrib, attribFields],
  )

  const updateEditableEntities = useCallback(
    async (entities: EntityUpdate[], pushToHistory: boolean, confirm: boolean) => {
      const editable = withoutReadOnlyRows(entities)
      if (!editable.length) return
      try {
        // validate the entities before updating
        validateUpdateEntities(editable, attribFields)
        if (confirm && !(await confirmEdits(editable))) return

        // if validation passes, update the entities
        return await updateOverviewEntities(editable, pushToHistory)
      } catch (error: any) {
        // if validation fails, show a toast and return
        toast.error(error.message)

        return Promise.reject(error)
      }
    },
    [updateOverviewEntities, attribFields, withoutReadOnlyRows, confirmEdits],
  )

  const inheritEditableEntities = useCallback(
    async (entities: InheritFromParentEntity[], pushToHistory: boolean, confirm: boolean) => {
      const editable = withoutReadOnlyRows(entities)
      if (!editable.length) return
      if (confirm && !(await confirmEdits([], editable))) return
      return inheritFromParent(editable, pushToHistory)
    },
    [inheritFromParent, withoutReadOnlyRows, confirmEdits],
  )

  // undo and redo (no history push) replay an edit that was already confirmed
  const handleUpdateEntities: CellEditingContextType['updateEntities'] = useCallback(
    (entities = [], pushToHistory = true, confirmed = false) =>
      updateEditableEntities(entities, pushToHistory, pushToHistory && !confirmed),
    [updateEditableEntities],
  )

  const handleInheritFromParent: InheritFromParent = useCallback(
    (entities = [], pushToHistory = true) =>
      inheritEditableEntities(entities, pushToHistory, pushToHistory),
    [inheritEditableEntities],
  )

  // Handle undo
  const handleUndo = async () => {
    const [entitiesToUndo, entitiesToInherit, callbacks] = undoHistory() || []

    if (entitiesToUndo && entitiesToUndo.length > 0) {
      try {
        await handleUpdateEntities(entitiesToUndo, false)
      } catch (error) {
        toast.error('Failed to undo changes')
      }
    }
    if (entitiesToInherit && entitiesToInherit.length > 0) {
      try {
        await handleInheritFromParent(entitiesToInherit, false)
      } catch (error) {
        toast.error('Failed to inherit changes')
      }
    }
    // Execute custom callbacks if any
    if (callbacks && callbacks.length > 0) {
      callbacks.forEach((callback) => {
        try {
          callback()
        } catch (error) {
          toast.error('Failed to execute custom undo action')
        }
      })
    }
  }

  // Handle redo
  const handleRedo = async () => {
    const [entitiesToRedo, entitiesToInherit, callbacks] = redoHistory() || []

    if (entitiesToRedo && entitiesToRedo.length > 0) {
      try {
        await handleUpdateEntities(entitiesToRedo, false)
      } catch (error) {
        toast.error('Failed to redo changes')
      }
    }
    if (entitiesToInherit && entitiesToInherit.length > 0) {
      try {
        await handleInheritFromParent(entitiesToInherit, false)
      } catch (error) {
        toast.error('Failed to inherit changes')
      }
    }
    // Execute custom callbacks if any
    if (callbacks && callbacks.length > 0) {
      callbacks.forEach((callback) => {
        try {
          callback()
        } catch (error) {
          toast.error('Failed to execute custom redo action')
        }
      })
    }
  }

  // Handle clearing cells
  const handleClear = useCallback(
    async (cells: CellId[]) => {
      // we explicity update the value of the cells to their default values
      const entityUpdates: EntityUpdate[] = []
      // of if they are inheritable, we inherit from the parent entity
      const entityInheriting: InheritFromParentEntity[] = []
      // Track subtasks to clear (include previous subtasks for history)
      const subtasksToClear: Array<{ taskId: string; previousSubtasks?: any[] }> = []

      for (const cellId of cells) {
        const { colId, rowId } = parseCellId(cellId) || {}
        if (!colId || !rowId) {
          console.warn(`Invalid cellId: ${cellId}`)
          continue
        }
        if (isRowReadOnly(rowId)) continue

        // a parent column (folder_tags, folder_attrib_*) clears the value of the row's parent
        const scoped = parseScopedColumnId(colId)
        if (scoped.scope !== 'primary') {
          const parent = getRowById(rowId)?.parents?.[scoped.scope]
          const attribField = scoped.isAttrib
            ? attribFields.find((f) => f.name === scoped.field)
            : undefined
          const isListField = !scoped.isAttrib && ['tags', 'assignees'].includes(scoped.field)
          if (!parent || (!attribField && !isListField)) continue
          if (attribField?.data.inherit) {
            const existingInherit = entityInheriting.find((e) => e.entityId === parent.id)
            if (existingInherit) {
              if (!existingInherit.attribs.includes(scoped.field))
                existingInherit.attribs.push(scoped.field)
            } else {
              entityInheriting.push({
                entityId: parent.id,
                attribs: [scoped.field],
                entityType: parent.entityType,
                ownAttrib: parent.ownAttrib || [],
                rowId,
                // the row only has the folder, the folder list knows its parent to inherit from
                folderId:
                  parent.entityType === 'folder'
                    ? projectFolders?.getFolderById(parent.id)?.parentId || undefined
                    : undefined,
              })
            }
          } else if (!entityUpdates.some((u) => u.id === parent.id && u.field === scoped.field)) {
            entityUpdates.push({
              id: parent.id,
              rowId,
              field: scoped.field,
              value: attribField
                ? attribField.data.default || getTypeDefaultValue(attribField.data.type)
                : getTypeDefaultValue('list_of_strings'),
              isAttrib: scoped.isAttrib,
              type: parent.entityType,
            })
          }
          continue
        }

        // get the entity from the rowId
        const entity = getEntityById(rowId)

        if (!entity) return

        // get the field name and check if it is an attribute
        const fieldName = colId.replace('attrib_', '')
        const isAttrib = colId.startsWith('attrib_')

        if (!fieldName) {
          console.warn(`Invalid column ID: ${colId}`)
          continue
        }

        // Special handling for subtasks
        if (colId === 'subtasks') {
          // Only clear subtasks for tasks
          if (entity.entityType === 'task') {
            const existingSubtasks = ('subtasks' in entity && entity.subtasks) || []
            subtasksToClear.push({ taskId: rowId, previousSubtasks: existingSubtasks })
          }
          continue
        }

        let defaultValue: any = null
        if (isAttrib) {
          // find default value for the attribute
          const attribField = attribFields.find((f) => f.name === fieldName)
          if (!attribField) {
            console.warn(`Attribute field not found: ${fieldName}`)
            continue
          }
          // inheritable attributes go back to the parent value; only folders and tasks have one
          const canInherit = entity.entityType === 'folder' || entity.entityType === 'task'
          if (attribField.data.inherit && canInherit) {
            // inherit from parent entity
            // check if this entity has already been added to the inheriting list
            const existingInherit = entityInheriting.find((e) => e.entityId === entity.entityId)
            if (existingInherit) {
              // add the attrib to the existing entity
              existingInherit.attribs.push(fieldName)
            } else {
              // add a new entity to the inheriting list
              entityInheriting.push({
                entityId: entity.entityId,
                attribs: [fieldName],
                entityType: entity.entityType,
                ownAttrib: entity.ownAttrib || [],
                rowId: rowId,
                folderId:
                  entity.entityType === 'folder'
                    ? entity.parentId
                    : entity.entityType === 'task'
                    ? entity.folderId
                    : undefined,
              })
            }
            continue
          } else {
            // set explicit default value
            defaultValue = attribField.data.default || getTypeDefaultValue(attribField.data.type)
          }
        } else if (fieldName === 'assignees') {
          // for assignees, we set it to an empty array
          defaultValue = getTypeDefaultValue('list_of_strings')
        } else if (fieldName === 'tags') {
          // for tags, we set it to an empty array
          defaultValue = getTypeDefaultValue('list_of_strings')
        } else {
          // we ignore other fields
          console.warn(`Field not editable: ${fieldName}`)
          continue
        }

        // create the entity update
        const update: EntityUpdate = {
          id: rowId,
          rowId: rowId,
          field: fieldName,
          value: defaultValue,
          isAttrib,
          type: entity.entityType,
        }

        entityUpdates.push(update)
      }

      // one warning for the whole clear
      if (!(await confirmEdits(entityUpdates, entityInheriting))) return

      // if we have updates, call the updateEntities function
      if (entityUpdates.length > 0) {
        try {
          await updateEditableEntities(entityUpdates, true, false)
        } catch (error) {
          toast.error('Failed to clear selected cells')
        }
      }

      // if we have inheritable attributes, call inheritFromParent
      if (entityInheriting.length > 0) {
        try {
          await inheritEditableEntities(entityInheriting, true, false)
        } catch (error) {
          toast.error('Failed to inherit parent values for cleared cells')
        }
      }

      // Clear subtasks by calling updateSubtasks with empty array
      if (subtasksToClear.length > 0) {
        try {
          // push undo/redo history entries for clearing subtasks
          if (pushHistory) {
            subtasksToClear.forEach(({ taskId, previousSubtasks }) => {
              const prev = previousSubtasks || []
              const undoCallback = () => {
                updateSubtasks({ projectName, taskId, subtasks: prev })
                  .unwrap()
                  .catch(() => {})
              }
              const redoCallback = () => {
                updateSubtasks({ projectName, taskId, subtasks: [] })
                  .unwrap()
                  .catch(() => {})
              }
              pushHistory([undoCallback], [redoCallback])
            })
          }

          const subtasksPromises = subtasksToClear.map(({ taskId }) =>
            updateSubtasks({ projectName, taskId, subtasks: [] }).unwrap(),
          )
          await Promise.all(subtasksPromises)
        } catch (error) {
          toast.error('Failed to clear subtasks')
        }
      }

      // if nothing was done, warn the user
      if (
        entityUpdates.length === 0 &&
        entityInheriting.length === 0 &&
        subtasksToClear.length === 0
      ) {
        toast.warn('No valid cells selected to clear')
      }
    },
    [
      attribFields,
      confirmEdits,
      updateEditableEntities,
      inheritEditableEntities,
      isRowReadOnly,
      projectName,
      updateSubtasks,
      pushHistory,
      getEntityById,
      getRowById,
      projectFolders,
    ],
  )

  const value = useMemo(
    () => ({
      editingCellId,
      setEditingCellId,
      isEditing,
      updateEntities: handleUpdateEntities,
      confirmEdits,
      inheritFromParent: handleInheritFromParent,
      undo: handleUndo,
      redo: handleRedo,
      history,
      getEditingDraft,
      setEditingDraft,
    }),
    [
      editingCellId,
      isEditing,
      handleUpdateEntities,
      confirmEdits,
      handleInheritFromParent,
      handleUndo,
      handleRedo,
      history,
      getEditingDraft,
      setEditingDraft,
    ],
  )

  // Listen for shortcuts
  // undo - ctrl + z
  // redo - ctrl + y or ctrl + shift + z
  // clear - backspace or delete
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isFromOtherTable(e, tableId)) return
      const target = e.target as HTMLElement
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable ||
        target.getAttribute('role') === 'textbox' ||
        target.tagName === 'LI'
      ) {
        return
      }

      // check focus is on table or body
      const isTableFocused = target?.closest('table') !== null || target === document.body

      if (!isTableFocused) return

      const isMac =
        typeof navigator !== 'undefined' &&
        // @ts-expect-error
        ((navigator.userAgentData &&
          // @ts-expect-error
          navigator.userAgentData.platform.toUpperCase().includes('MAC')) ||
          navigator.userAgent.toUpperCase().includes('MAC'))
      const ctrlKey = isMac ? e.metaKey : e.ctrlKey

      // undo
      if (ctrlKey && e.key === 'z') {
        e.preventDefault()
        if (canUndo) handleUndo()
      }
      // redo
      if (
        (ctrlKey && e.key === 'y') ||
        (ctrlKey && e.shiftKey && e.key === 'z') ||
        (ctrlKey && e.key === 'Z')
      ) {
        e.preventDefault()
        if (canRedo) handleRedo()
      }
      // clear
      if ((e.key === 'Backspace' && !(e.ctrlKey || e.metaKey)) || e.key === 'Delete') {
        // check we have cells selected
        if (!selectedCells.size) return
        e.preventDefault()

        // find selected cells elements
        const selectedCellElements = Array.from(selectedCells).map((cellId) =>
          document.getElementById(cellId),
        )

        // check the cell is editable from the classnames
        const isEditable = (cell: HTMLElement | null) => cell?.classList.contains('editable')

        // filter out non-editable cells
        const editableCells = selectedCellElements.filter(isEditable)
        if (editableCells.length === 0) {
          toast.warn('No editable cells selected to clear')
          return
        }
        // clear the selected cells
        handleClear(editableCells.map((cell) => cell?.id).filter(Boolean) as CellId[])
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [canUndo, canRedo, handleUndo, handleRedo, selectedCells, handleClear, tableId])

  return <CellEditingContext.Provider value={value}>{children}</CellEditingContext.Provider>
}
