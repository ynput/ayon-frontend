// Folders and tasks the user creates are shown, scrolled to and highlighted, even when the filters
// hide them. Once the highlight is over, the ones the filters hide leave the table and a toast says
// why, with a button that clears the filters.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast, type Id } from 'react-toastify'
import { Button } from '@ynput/ayon-react-components'
import type { OperationResponseModel } from '@shared/api'
import { ROW_HIGHLIGHT_MS } from '@shared/containers/ProjectTreeTable'

type NewEntity = { id: string; entityType: 'folder' | 'task'; createdAt: number }

// scrolled to once it is in the table, then the rows to select are selected
type ScrollTarget = { rowId: string; selectIds: string[] }

type State = {
  projectName: string
  entities: NewEntity[]
  // hidden by the filters the user is clearing: highlighted again once the filters have changed
  afterClear: { filtersKey: string; entities: NewEntity[] } | null
}

type Params = {
  projectName: string
  filtersKey: string // changes whenever the filters or the search change
  canClearFilters: boolean
  getFilterMatches: (entities: { folderIds: string[]; taskIds: string[] }) => Promise<Set<string>>
  getEntityLabel: (id: string) => string | undefined
  onClearFilters: () => void
}

const NO_ENTITIES: NewEntity[] = []

const getHiddenMessage = (hidden: NewEntity[], getEntityLabel: Params['getEntityLabel']) => {
  if (hidden.length === 1) {
    const [{ id, entityType }] = hidden
    const label = getEntityLabel(id)
    return `${label ? `"${label}"` : `The new ${entityType}`} does not match the current filters.`
  }
  const types = new Set(hidden.map((entity) => entity.entityType))
  const noun = types.size > 1 ? 'folders and tasks' : `${hidden[0].entityType}s`
  return `${hidden.length} new ${noun} do not match the current filters.`
}

export const useNewEntitiesFeedback = ({
  projectName,
  filtersKey,
  canClearFilters,
  getFilterMatches,
  getEntityLabel,
  onClearFilters,
}: Params) => {
  const [state, setState] = useState<State>({ projectName, entities: [], afterClear: null })
  const [scrollTarget, setScrollTarget] = useState<ScrollTarget | null>(null)

  if (state.projectName !== projectName) {
    setState({ projectName, entities: [], afterClear: null })
  } else if (state.afterClear && state.afterClear.filtersKey !== filtersKey) {
    // the filters the user cleared are gone: highlight what they hid, now that it shows
    const createdAt = Date.now()
    const shown = state.afterClear.entities.map((entity) => ({ ...entity, createdAt }))
    const shownIds = new Set(shown.map((entity) => entity.id))
    const others = state.entities.filter((entity) => !shownIds.has(entity.id))
    setState({ projectName, entities: [...others, ...shown], afterClear: null })
    setScrollTarget({ rowId: shown[0].id, selectIds: shown.map((entity) => entity.id) })
  }
  const entities = state.projectName === projectName ? state.entities : NO_ENTITIES

  // `stayOpen`: the dialog stays open to create more, and the selection is where those are created
  const onEntitiesCreated = useCallback((ops: OperationResponseModel[], stayOpen: boolean) => {
    const createdAt = Date.now()
    const created = ops.flatMap((op): NewEntity[] =>
      op.type === 'create' &&
      op.entityId &&
      (op.entityType === 'folder' || op.entityType === 'task')
        ? [{ id: op.entityId, entityType: op.entityType, createdAt }]
        : [],
    )
    if (!created.length) return
    setState((prev) => ({ ...prev, entities: [...prev.entities, ...created] }))
    setScrollTarget({
      rowId: created[0].id,
      selectIds: stayOpen ? [] : created.map((entity) => entity.id),
    })
  }, [])

  const onScrolledToRow = useCallback(() => setScrollTarget(null), [])

  // the latest values for the timer, so new renders don't restart it
  const latest = useRef({ filtersKey, canClearFilters, getFilterMatches, getEntityLabel })
  latest.current = { filtersKey, canClearFilters, getFilterMatches, getEntityLabel }
  const onClearFiltersRef = useRef(onClearFilters)
  onClearFiltersRef.current = onClearFilters

  // one toast for everything hidden while it is shown, e.g. several made with "Create more"
  const hiddenToast = useRef<{ id: Id; entities: NewEntity[] } | null>(null)
  const showHiddenToast = useCallback((newlyHidden: NewEntity[]) => {
    const shown = hiddenToast.current
    const previous = shown && toast.isActive(shown.id) ? shown : null
    const hidden = [...(previous?.entities ?? []), ...newlyHidden]
    const toastId = previous?.id ?? `new-entities-hidden-${Date.now()}`
    hiddenToast.current = { id: toastId, entities: hidden }
    const content = (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span>{getHiddenMessage(hidden, latest.current.getEntityLabel)}</span>
        {latest.current.canClearFilters && (
          <Button
            label="Clear filters"
            onClick={() => {
              toast.dismiss(toastId)
              hiddenToast.current = null
              const { filtersKey: clearedKey } = latest.current
              setState((prev) => ({ ...prev, afterClear: { filtersKey: clearedKey, entities: hidden } }))
              onClearFiltersRef.current()
            }}
          />
        )}
      </div>
    )
    if (previous) toast.update(toastId, { render: content, autoClose: 10000 })
    else toast.info(content, { toastId, autoClose: 10000 })
  }, [])

  // Leaving the project or the page: its toast would clear filters that are no longer shown, and a
  // check still running is for rows that are gone.
  const session = useRef(0)
  useEffect(
    () => () => {
      session.current += 1
      if (hiddenToast.current) toast.dismiss(hiddenToast.current.id)
      hiddenToast.current = null
    },
    [projectName],
  )

  // When an entity's highlight is over: stop keeping it, and say so if the filters hide it. The
  // filters are the ones current then, also when they changed while it was highlighted.
  const checking = useRef(new Set<string>())
  useEffect(() => {
    const waiting = entities.filter((entity) => !checking.current.has(entity.id))
    if (!waiting.length) return
    const firstEnd = Math.min(...waiting.map((entity) => entity.createdAt)) + ROW_HIGHLIGHT_MS
    const timeout = setTimeout(async () => {
      // a little early is fine: the timer can fire before Date.now() reaches the end
      const due = waiting.filter((entity) => entity.createdAt + ROW_HIGHLIGHT_MS <= Date.now() + 50)
      const { filtersKey: checkedKey, getFilterMatches: getMatches } = latest.current
      const checkedSession = session.current
      due.forEach((entity) => checking.current.add(entity.id))
      const matches = await getMatches({
        folderIds: due.filter((entity) => entity.entityType === 'folder').map((entity) => entity.id),
        taskIds: due.filter((entity) => entity.entityType === 'task').map((entity) => entity.id),
      }).catch(() => null) // unknown: stop keeping them without a toast
      due.forEach((entity) => checking.current.delete(entity.id))
      if (session.current !== checkedSession) return

      // the filters changed while asking: ask again with the new ones (a new array runs this again)
      if (latest.current.filtersKey !== checkedKey) {
        setState((prev) => ({ ...prev, entities: [...prev.entities] }))
        return
      }
      const dueIds = new Set(due.map((entity) => entity.id))
      setState((prev) => ({
        ...prev,
        entities: prev.entities.filter((entity) => !dueIds.has(entity.id)),
      }))
      setScrollTarget((prev) => (prev && dueIds.has(prev.rowId) ? null : prev))
      if (!matches) return
      const hidden = due.filter((entity) => !matches.has(entity.id))
      if (hidden.length) showHiddenToast(hidden)
    }, Math.max(0, firstEnd - Date.now()))
    return () => clearTimeout(timeout)
  }, [entities, showHiddenToast])

  return useMemo(() => {
    const keepFolderIds: string[] = []
    const keepTaskIds: string[] = []
    const highlightedRows = new Map<string, number>()
    for (const entity of entities) {
      ;(entity.entityType === 'folder' ? keepFolderIds : keepTaskIds).push(entity.id)
      highlightedRows.set(entity.id, entity.createdAt)
    }
    return {
      keepFolderIds,
      keepTaskIds,
      highlightedRows,
      scrollToRowId: scrollTarget?.rowId ?? null,
      rowsToSelect: scrollTarget?.selectIds,
      onScrolledToRow,
      onEntitiesCreated,
    }
  }, [entities, scrollTarget, onScrolledToRow, onEntitiesCreated])
}
