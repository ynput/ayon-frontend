// Fills in a shown column for the products page's loaded versions and products
// (see useAttribBackfill)
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit'
import { gqlApi } from '@shared/api/generated'
import { mergeLoadedAttribNames } from '@shared/containers/ProjectTreeTable/utils/attribNames'
import type { AttribValuesById } from '@shared/hooks/useAttribBackfill'
import { parseAttrib } from '../overview/parseJSONField'
import {
  injectedVersionsPageApi,
  type GetGroupedVersionsListResult,
  type GetProductsResult,
  type GetVersionsResult,
  type ProductNode,
  type VersionNode,
} from './getVersionsProducts'

type Dispatch = ThunkDispatch<any, any, UnknownAction>
type Fill = { values: AttribValuesById; ids: string[]; names: string[] }

export const loadVersionAttribs = async (
  dispatch: Dispatch,
  projectName: string,
  versionIds: string[],
  names: string[],
): Promise<AttribValuesById> => {
  const result = await dispatch(
    gqlApi.endpoints.GetVersionsAttribs.initiate(
      { projectName, versionIds, names, first: versionIds.length },
      { subscribe: false, forceRefetch: true },
    ),
  ).unwrap()
  return new Map(
    result.project.versions.edges.map(({ node }) => [node.id, parseAttrib(node.attrib)] as const),
  )
}

export const loadProductAttribs = async (
  dispatch: Dispatch,
  projectName: string,
  productIds: string[],
  names: string[],
): Promise<AttribValuesById> => {
  const result = await dispatch(
    gqlApi.endpoints.GetProductsAttribs.initiate(
      { projectName, productIds, names, first: productIds.length },
      { subscribe: false, forceRefetch: true },
    ),
  ).unwrap()
  return new Map(
    result.project.products.edges.map(({ node }) => [node.id, parseAttrib(node.attrib)] as const),
  )
}

const filler = <T extends { id: string; attrib: Record<string, any> }>({
  values,
  ids,
  names,
}: Fill) => {
  const entityIds = new Set(ids)
  return (entity: (T & { loadedAttribNames?: string[] | null }) | null | undefined) => {
    if (!entity || !entityIds.has(entity.id)) return
    entity.attrib = { ...entity.attrib, ...values.get(entity.id) }
    entity.loadedAttribNames = mergeLoadedAttribNames(entity.loadedAttribNames, names)
  }
}

// patches the versions, also the products' featured versions, in every cache that holds them
export const fillVersionAttribs = (dispatch: Dispatch, state: any, fill: Fill) => {
  const fillVersion = filler<VersionNode>(fill)
  const util = injectedVersionsPageApi.util
  const tags = fill.ids.map((id) => ({ type: 'version' as const, id }))

  for (const { endpointName, originalArgs } of util.selectInvalidatedBy(state, tags)) {
    if (endpointName === 'getVersionsInfinite') {
      dispatch(
        util.updateQueryData(endpointName, originalArgs, (draft) => {
          draft.pages.forEach((page: GetVersionsResult) => page.versions.forEach(fillVersion))
        }),
      )
    } else if (endpointName === 'getVersionsByProducts') {
      dispatch(
        util.updateQueryData(endpointName, originalArgs, (draft: GetVersionsResult) => {
          draft.versions.forEach(fillVersion)
        }),
      )
    } else if (endpointName === 'getGroupedVersionsList') {
      dispatch(
        util.updateQueryData(endpointName, originalArgs, (draft: GetGroupedVersionsListResult) => {
          draft.versions.forEach(fillVersion)
        }),
      )
    } else if (endpointName === 'getProductsInfinite') {
      dispatch(
        util.updateQueryData(endpointName, originalArgs, (draft) => {
          draft.pages.forEach((page: GetProductsResult) =>
            page.products.forEach((product) => fillVersion(product.featuredVersion)),
          )
        }),
      )
    }
  }
}

// patches the products in every cache that holds them
export const fillProductAttribs = (dispatch: Dispatch, state: any, fill: Fill) => {
  const fillProduct = filler<ProductNode>(fill)
  const util = injectedVersionsPageApi.util
  const tags = fill.ids.map((id) => ({ type: 'product' as const, id }))

  for (const { endpointName, originalArgs } of util.selectInvalidatedBy(state, tags)) {
    if (endpointName !== 'getProductsInfinite') continue
    dispatch(
      util.updateQueryData(endpointName, originalArgs, (draft) => {
        draft.pages.forEach((page: GetProductsResult) => page.products.forEach(fillProduct))
      }),
    )
  }
}
