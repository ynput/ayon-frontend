// Fills in a shown column for the products page's loaded versions and products
// (see useAttribBackfill)
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit'
import { gqlApi } from '@shared/api/generated'
import { fillMissingAttribs } from '@shared/containers/ProjectTreeTable/utils/attribNames'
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
type Fill = { values: AttribValuesById; names: string[] }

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

// fills the entities the response has, only with the names they miss
const filler =
  <T extends { id: string; attrib: Record<string, any> }>({ values, names }: Fill) =>
  (entity: (T & { loadedAttribNames?: string[] | null }) | null | undefined) => {
    const entityValues = entity && values.get(entity.id)
    if (entity && entityValues) fillMissingAttribs(entity, entityValues, names)
  }

const tagsOf = (type: 'version' | 'product', { values }: Fill) =>
  [...values.keys()].map((id) => ({ type, id }))

// patches the versions, also the products' featured versions, in every cache that holds them
export const fillVersionAttribs = (dispatch: Dispatch, state: any, fill: Fill) => {
  const fillVersion = filler<VersionNode>(fill)
  const util = injectedVersionsPageApi.util
  const tags = tagsOf('version', fill)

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
  const tags = tagsOf('product', fill)

  for (const { endpointName, originalArgs } of util.selectInvalidatedBy(state, tags)) {
    if (endpointName !== 'getProductsInfinite') continue
    dispatch(
      util.updateQueryData(endpointName, originalArgs, (draft) => {
        draft.pages.forEach((page: GetProductsResult) => page.products.forEach(fillProduct))
      }),
    )
  }
}
