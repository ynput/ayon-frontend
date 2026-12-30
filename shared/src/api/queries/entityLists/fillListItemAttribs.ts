// Fills in a shown column for the Lists table's loaded items (see useAttribBackfill)
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit'
import { gqlApi } from '@shared/api/generated'
import { mergeLoadedAttribNames } from '@shared/containers/ProjectTreeTable/utils/attribNames'
import type { AttribValuesById } from '@shared/hooks/useAttribBackfill'
import { parseAttrib } from '../overview/parseJSONField'
import { patchListItemEntityValues, patchListItemListValues } from './listItemValues'
import type { EntityListItem, GetListItemsResult } from './types'
import listsApi from './getLists'

type Dispatch = ThunkDispatch<any, any, UnknownAction>

// both maps of each item: { listAttrib, entityAttrib } by item id
export const loadListItemAttribs = async (
  dispatch: Dispatch,
  projectName: string,
  listId: string,
  itemIds: string[],
  names: string[],
): Promise<AttribValuesById> => {
  const result = await dispatch(
    gqlApi.endpoints.GetListItemsAttribs.initiate(
      {
        projectName,
        listId,
        filter: JSON.stringify({ conditions: [{ key: 'id', operator: 'in', value: itemIds }] }),
        first: itemIds.length,
        itemAttribNames: names,
        entityAttribNames: names,
      },
      { subscribe: false, forceRefetch: true },
    ),
  ).unwrap()
  const edges = result.project.entityLists.edges[0]?.node.items.edges || []
  return new Map(
    edges.map((edge) => [
      edge.id,
      { listAttrib: parseAttrib(edge.itemAttrib), entityAttrib: parseAttrib(edge.entityAttrib) },
    ]),
  )
}

// patches the items of the list in every cache that holds them
export const fillListItemAttribs = (
  dispatch: Dispatch,
  state: any,
  { values, ids, names }: { values: AttribValuesById; ids: string[]; names: string[] },
) => {
  const itemIds = new Set(ids)
  const fill = (item: EntityListItem) => {
    if (!itemIds.has(item.id)) return
    const itemValues = values.get(item.id)
    patchListItemListValues(item, itemValues?.listAttrib)
    patchListItemEntityValues(item, itemValues?.entityAttrib)
    item.loadedAttribNames = mergeLoadedAttribNames(item.loadedAttribNames, names)
  }

  const tags = ids.map((id) => ({ type: 'entityListItem' as const, id }))
  for (const { endpointName, originalArgs } of listsApi.util.selectInvalidatedBy(state, tags)) {
    if (endpointName !== 'getListItemsInfinite') continue
    dispatch(
      listsApi.util.updateQueryData(endpointName, originalArgs, (draft) => {
        draft.pages.forEach((page: GetListItemsResult) =>
          (page.items as EntityListItem[]).forEach(fill),
        )
      }),
    )
  }
}
