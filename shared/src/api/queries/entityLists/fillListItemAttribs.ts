// Fills in a shown column for the Lists table's loaded items (see useAttribBackfill)
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit'
import { gqlApi } from '@shared/api/generated'
import {
  getMissingAttribNames,
  mergeLoadedAttribNames,
} from '@shared/containers/ProjectTreeTable/utils/attribNames'
import type { AttribValuesById } from '@shared/hooks/useAttribBackfill'
import { parseAttrib } from '../overview/parseJSONField'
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

// both maps, only for the names the item misses (newer values win over an older response)
const fillItem = (item: EntityListItem, values: Record<string, any>, names: string[]) => {
  const missing = getMissingAttribNames(item, names)
  if (!missing.length) return
  const listAttrib = { ...item.listAttrib }
  const entityAttrib = { ...item.entityAttrib }
  for (const name of missing) {
    if (name in values.listAttrib) listAttrib[name] = values.listAttrib[name]
    else delete listAttrib[name]
    if (name in values.entityAttrib) entityAttrib[name] = values.entityAttrib[name]
    else delete entityAttrib[name]
  }
  item.listAttrib = listAttrib
  item.entityAttrib = entityAttrib
  item.loadedAttribNames = mergeLoadedAttribNames(item.loadedAttribNames, missing)
}

// patches the items the response has in every cache of the list that holds them
export const fillListItemAttribs = (
  dispatch: Dispatch,
  state: any,
  { values, names }: { values: AttribValuesById; names: string[] },
) => {
  const fill = (item: EntityListItem) => {
    const itemValues = values.get(item.id)
    if (itemValues) fillItem(item, itemValues, names)
  }

  const tags = [...values.keys()].map((id) => ({ type: 'entityListItem' as const, id }))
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
