import api from '@shared/api/base'
import type { SearchEntityLink } from '../links/getLinks'

export const PROJECT_SEARCH_ENTITY_TYPES = ['folder', 'task', 'product', 'version'] as const
export type ProjectSearchEntityType = (typeof PROJECT_SEARCH_ENTITY_TYPES)[number]
export const isProjectSearchEntityType = (type: string): type is ProjectSearchEntityType =>
  (PROJECT_SEARCH_ENTITY_TYPES as readonly string[]).includes(type)
// first release with the search endpoint and reviewables_only
export const PROJECT_SEARCH_MIN_VERSION = '1.9.1'
const PROJECT_SEARCH_LIMIT = 50

export type ProjectSearchResult = {
  entityType: string
  entityId: string
  folder: { id: string; name: string; label?: string | null; folderType?: string; path: string }
  task?: { id: string; name: string; label?: string | null; taskType?: string | null } | null
  product?: { id: string; name: string; productType?: string | null } | null
  version?: { id: string; version: number; hasReviewables?: boolean } | null
}

export type GetProjectSearchArgs = {
  projectName: string
  addonVersion: string
  q: string
  entityTypes: ProjectSearchEntityType[]
  reviewablesOnly?: boolean // versions without reviewables are left out before the limit
}

const getVersionName = (version: number) =>
  version < 0 ? 'HERO' : `v${String(version).padStart(3, '0')}`

export const projectSearchResultToLink = (result: ProjectSearchResult): SearchEntityLink => {
  const { entityType, entityId, folder, task, product, version } = result
  const segments = (folder.path || '').split('/').filter(Boolean)

  let name = folder.name
  let label = folder.label || folder.name
  let subType: string | undefined = folder.folderType
  let parents = segments

  if (entityType === 'folder') {
    parents = segments.slice(0, -1)
  } else if (entityType === 'task' && task) {
    name = task.name
    label = task.label || task.name
    subType = task.taskType || undefined
  } else if (entityType === 'product' && product) {
    name = product.name
    label = product.name
    subType = product.productType || undefined
  } else if (entityType === 'version' && version) {
    name = getVersionName(version.version)
    label = name
    subType = undefined
    parents = product ? [...segments, product.name] : segments
  }

  return {
    id: entityId,
    name,
    label,
    entityType,
    parents,
    icon: undefined,
    subType,
    folderId: entityType === 'folder' ? undefined : folder.id,
    productId: entityType === 'version' ? product?.id : undefined,
    hasReviewables: entityType === 'version' ? version?.hasReviewables : undefined,
    thumbnail: entityType === 'product' ? undefined : { entityType, entityId },
  }
}

const projectSearchApi = api.injectEndpoints({
  endpoints: (build) => ({
    getProjectSearch: build.query<SearchEntityLink[], GetProjectSearchArgs>({
      query: ({ projectName, addonVersion, q, entityTypes, reviewablesOnly }) => {
        const params = new URLSearchParams({ q, limit: String(PROJECT_SEARCH_LIMIT) })
        entityTypes.forEach((type) => params.append('entity_types', type))
        if (reviewablesOnly) params.set('reviewables_only', 'true')
        return {
          url: `/api/addons/powerpack/${addonVersion}/projects/${encodeURIComponent(
            projectName,
          )}/search?${params}`,
        }
      },
      transformResponse: (response: { results: ProjectSearchResult[] }) =>
        (response.results || []).map(projectSearchResultToLink),
      keepUnusedDataFor: 10,
    }),
  }),
})

export const { useGetProjectSearchQuery } = projectSearchApi
