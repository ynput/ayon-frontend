import { Dispatch, SetStateAction, useMemo, useState } from 'react'
import type { ExpandedState, RowSelectionState } from '@tanstack/react-table'
import type { FolderListItem, SearchEntityLink } from '@shared/api'
import type { PickerEntityType, PickerSelection } from '../EntityPickerDialog'
import { getExpandedFoldersFromIds } from '../util'

interface UseSearchPicksProps {
  /** the types that can be picked: one, or several when browsing the project */
  entityTypes: PickerEntityType[]
  isMultiSelect?: boolean
  rowSelection: PickerSelection
  setEntityRowSelection: (selection: RowSelectionState, entityType: PickerEntityType) => void
  /** an addon search is there */
  canSearch: boolean
  /** all the project's folders, not only the ones a column filter shows */
  folders: FolderListItem[]
  setExpanded: Dispatch<SetStateAction<ExpandedState>>
  resetColumnSearch: () => void
  /** the query the dialog opens with */
  initialQuery?: string
}

const toSelection = (ids: (string | undefined)[]) =>
  Object.fromEntries(ids.filter(Boolean).map((id) => [id, true])) as RowSelectionState

// The search query, and rows picked in its results: kept while selected, revealed in the columns
// when the query is cleared
export const useSearchPicks = ({
  entityTypes,
  isMultiSelect,
  rowSelection,
  setEntityRowSelection,
  canSearch,
  folders,
  setExpanded,
  resetColumnSearch,
  initialQuery = '',
}: UseSearchPicksProps) => {
  const [query, setQuery] = useState(initialQuery)
  const isSearching = canSearch && !!query.trim()
  const [picks, setPicks] = useState<Record<string, SearchEntityLink>>({})
  // rows to bring into view in each column once the picks are revealed
  const [revealedIds, setRevealedIds] = useState<Partial<Record<PickerEntityType, string>>>({})

  const isPickSelected = (pick: SearchEntityLink) =>
    !!rowSelection[pick.entityType as PickerEntityType]?.[pick.id]

  const selected = entityTypes.flatMap((type) =>
    Object.keys(rowSelection[type] || {})
      .filter((id) => rowSelection[type][id] && picks[id])
      .map((id) => picks[id]),
  )

  // picks and their products count as loaded: the product can be on a page not loaded yet
  const searchedIds = useMemo(
    () =>
      Object.values(picks)
        .filter((pick) => rowSelection[pick.entityType as PickerEntityType]?.[pick.id])
        .flatMap((pick) => (pick.productId ? [pick.id, pick.productId] : [pick.id])),
    [picks, rowSelection],
  )

  const pick = (link: SearchEntityLink) => setPicks((prev) => ({ ...prev, [link.id]: link }))

  // a result clicked in the search: selected, or deselected when it was. A single pick replaces
  // the pick of any type.
  const toggle = (link: SearchEntityLink) => {
    const type = link.entityType as PickerEntityType
    const current = rowSelection[type] || {}
    if (isPickSelected(link)) {
      const rest = Object.fromEntries(Object.entries(current).filter(([id]) => id !== link.id))
      return setEntityRowSelection(rest, type)
    }
    if (!isMultiSelect) {
      for (const other of entityTypes) if (other !== type) setEntityRowSelection({}, other)
    }
    const next = isMultiSelect ? { ...current, [link.id]: true } : { [link.id]: true }
    setEntityRowSelection(next, type)
    pick(link)
  }

  // open the columns at the picks, like an initial selection
  const reveal = () => {
    if (!selected.length) return
    // multi-select keeps what was already picked in the columns
    const withParents = (prev: RowSelectionState | undefined, ids: (string | undefined)[]) =>
      isMultiSelect ? { ...prev, ...toSelection(ids) } : toSelection(ids)
    // a folder pick is its own folder, the others open their folder (and product)
    const inFolders = selected.filter((p) => p.entityType !== 'folder')
    const folderIds = inFolders.map((p) => p.folderId)
    const productIds = inFolders.map((p) => p.productId)

    if (inFolders.length) {
      setEntityRowSelection(withParents(rowSelection.folder, folderIds), 'folder')
      if (productIds.some(Boolean)) {
        setEntityRowSelection(withParents(rowSelection.product, productIds), 'product')
      }
    }
    const last = selected[selected.length - 1]
    const lastType = last.entityType as PickerEntityType
    setRevealedIds({
      folder: lastType === 'folder' ? last.id : last.folderId,
      product: last.productId,
      [lastType]: last.id,
    })
    // column filters could hide the picks
    resetColumnSearch()

    const revealIds = selected
      .map((p) => (p.entityType === 'folder' ? p.id : p.folderId))
      .filter(Boolean) as string[]
    setExpanded((prev) =>
      prev === true ? prev : { ...prev, ...getExpandedFoldersFromIds(revealIds, folders) },
    )
  }

  const changeQuery = (value: string) => {
    if (!value.trim() && isSearching) reveal()
    setQuery(value)
  }

  return {
    query,
    isSearching,
    picks: Object.values(picks),
    searchedIds,
    revealedIds,
    toggle,
    setQuery: changeQuery,
  }
}
