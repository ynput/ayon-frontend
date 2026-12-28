import { Dispatch, SetStateAction, useMemo, useState } from 'react'
import type { ExpandedState, RowSelectionState } from '@tanstack/react-table'
import type { FolderListItem, SearchEntityLink } from '@shared/api'
import type { PickerEntityType, PickerSelection } from '../EntityPickerDialog'
import { getExpandedFoldersFromIds } from '../util'

interface UseSearchPicksProps {
  entityType: PickerEntityType
  isMultiSelect?: boolean
  rowSelection: PickerSelection
  setEntityRowSelection: (selection: RowSelectionState, entityType: PickerEntityType) => void
  /** an addon search is there */
  canSearch: boolean
  /** all the project's folders, not only the ones a column filter shows */
  folders: FolderListItem[]
  setExpanded: Dispatch<SetStateAction<ExpandedState>>
  resetColumnSearch: () => void
}

const toSelection = (ids: (string | undefined)[]) =>
  Object.fromEntries(ids.filter(Boolean).map((id) => [id, true])) as RowSelectionState

// The search query, and rows picked in its results: kept while selected, revealed in the columns
// when the query is cleared
export const useSearchPicks = ({
  entityType,
  isMultiSelect,
  rowSelection,
  setEntityRowSelection,
  canSearch,
  folders,
  setExpanded,
  resetColumnSearch,
}: UseSearchPicksProps) => {
  const [query, setQuery] = useState('')
  const isSearching = canSearch && !!query.trim()
  const [picks, setPicks] = useState<Record<string, SearchEntityLink>>({})
  // rows to bring into view in each column once the picks are revealed
  const [revealedIds, setRevealedIds] = useState<Partial<Record<PickerEntityType, string>>>({})

  const selected = Object.keys(rowSelection[entityType] || {})
    .filter((id) => rowSelection[entityType][id] && picks[id])
    .map((id) => picks[id])

  // picks and their products count as loaded: the product can be on a page not loaded yet
  const searchedIds = useMemo(
    () =>
      Object.values(picks)
        .filter((pick) => rowSelection[entityType]?.[pick.id])
        .flatMap((pick) => (pick.productId ? [pick.id, pick.productId] : [pick.id])),
    [picks, rowSelection, entityType],
  )

  const pick = (link: SearchEntityLink) => setPicks((prev) => ({ ...prev, [link.id]: link }))

  // a result clicked in the search: selected, or deselected when it was
  const toggle = (link: SearchEntityLink) => {
    const current = rowSelection[entityType] || {}
    if (current[link.id]) {
      const rest = Object.fromEntries(Object.entries(current).filter(([id]) => id !== link.id))
      return setEntityRowSelection(rest, entityType)
    }
    const next = isMultiSelect ? { ...current, [link.id]: true } : { [link.id]: true }
    setEntityRowSelection(next, entityType)
    pick(link)
  }

  // open the columns at the picks, like an initial selection
  const reveal = () => {
    if (!selected.length) return
    // multi-select keeps what was already picked in the columns
    const withParents = (prev: RowSelectionState | undefined, ids: (string | undefined)[]) =>
      isMultiSelect ? { ...prev, ...toSelection(ids) } : toSelection(ids)
    const folderIds = selected.map((p) => p.folderId)
    const productIds = selected.map((p) => p.productId)

    if (entityType !== 'folder') {
      setEntityRowSelection(withParents(rowSelection.folder, folderIds), 'folder')
      if (entityType === 'version' && productIds.some(Boolean)) {
        setEntityRowSelection(withParents(rowSelection.product, productIds), 'product')
      }
    }
    const last = selected[selected.length - 1]
    setRevealedIds({
      folder: entityType === 'folder' ? last.id : last.folderId,
      product: last.productId,
      [entityType]: last.id,
    })
    // column filters could hide the picks
    resetColumnSearch()

    const revealIds = (entityType === 'folder' ? selected.map((p) => p.id) : folderIds).filter(
      Boolean,
    ) as string[]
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
