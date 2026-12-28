import { useCallback } from 'react'
import { useDispatch } from 'react-redux'
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit'
import { matchSorter, rankings } from 'match-sorter'
import type { ProjectSearchPickEntityType, ProjectSearchPickResult } from '@ynput/ayon-addon'
import {
  mentionSearchQueries,
  type MentionSearchFolder,
  type MentionSearchResult,
  type MentionSearchType,
} from '@shared/api'
import { useHasPowerLicense } from '@shared/context/powerpack/PowerpackContextInstance'
import { getVersionName } from '@shared/containers/EntityPickerDialog/util/searchResultToLink'
import { getEntityTypeIcon } from '@shared/util'
import { getFuzzyDate } from '@shared/containers/Feed/components/ActivityDateHelpers'
import { useLoadModule } from '@shared/hooks/useLoadModule'
import type { MentionItem, MentionQuery, MentionSource } from '../types'

// search results shown at once
const SEARCH_LIMIT = 5
// shorter searches match too much to be useful
const MIN_SEARCH_LENGTH = 2

// Power Pack's project search, the `mentionSearch` module of its `powerpack` remote: the entities of
// `entityTypes` matching every word of `text`, best first. Kept in the shape of a slot piece (one
// context object, a default export) so it can become an addon slot contribution later: then only
// the loading here changes, from useLoadModule to useContributions.
export type ProjectEntitySearch = (context: {
  projectName: string
  text: string
  entityTypes: ProjectSearchPickEntityType[]
  limit: number
  signal: AbortSignal
}) => Promise<ProjectSearchPickResult[]>

interface TypeIcon {
  name: string
  icon?: string | null
  color?: string | null
}

export interface ProjectMentionSearchOptions {
  projectName?: string
  folderTypes?: TypeIcon[]
  taskTypes?: TypeIcon[]
  productTypes?: TypeIcon[]
}

// the end of a folder path, enough to tell same-named entities apart
const shortPath = (path = '', segments = 2) =>
  path.split('/').filter(Boolean).slice(-segments).join('/')

const parentPath = (path = '') => path.split('/').filter(Boolean).slice(0, -1).join('/')

const folderName = (path = '') => shortPath(path, 1)

// version names are searched as written, `v3` finds `v003`
const toSearchTerm = (term: string) =>
  term.replace(/^v(\d{1,2})$/i, (_, n: string) => `v${n.padStart(3, '0')}`)

const getType = (list: TypeIcon[] | undefined, name?: string | null) =>
  name ? list?.find((type) => type.name === name) : undefined

// a folder to mention, shown with the end of its parent path
export const getFolderMention = (
  folder: MentionSearchFolder,
  folderTypes?: TypeIcon[],
): MentionItem & { keywords: string[] } => ({
  type: 'folder',
  id: folder.id,
  label: folder.label || folder.name,
  context: shortPath(parentPath(folder.path)) || undefined,
  icon: getType(folderTypes, folder.folderType)?.icon || getEntityTypeIcon('folder'),
  keywords: [folder.name, folder.label || '', folder.path],
})

// mention options for found or picked folders, tasks and versions
export const getEntityMentionItems = (
  result: MentionSearchResult,
  { folderTypes, taskTypes, productTypes }: Omit<ProjectMentionSearchOptions, 'projectName'>,
): MentionItem[] => [
  ...result.tasks.map((task) => {
    const taskType = getType(taskTypes, task.taskType)
    const label = task.label || task.name
    return {
      type: 'task',
      id: task.id,
      label,
      mentionLabel: `${folderName(task.folder.path)}/${label}`,
      context: shortPath(task.folder.path),
      icon: taskType?.icon || getEntityTypeIcon('task'),
      color: taskType?.color || undefined,
    }
  }),
  ...result.folders.map((folder) => getFolderMention(folder, folderTypes)),
  ...result.versions.map((version) => ({
    type: 'version',
    id: version.id,
    label: version.name,
    context: `${folderName(version.product.folder.path)}/${version.product.name}`,
    mentionLabel: `${folderName(version.product.folder.path)}/${version.product.name}/${
      version.name
    }`,
    icon: getType(productTypes, version.product.productType)?.icon || getEntityTypeIcon('version'),
    suffix: getFuzzyDate(new Date(version.createdAt)),
  })),
]

// a search result as a mention option, tasks and versions named with their folder (and product)
const toMentionItem = (
  { entityType, entityId, folder, task, product, version }: ProjectSearchPickResult,
  { folderTypes, taskTypes, productTypes }: Omit<ProjectMentionSearchOptions, 'projectName'>,
): MentionItem | null => {
  if (entityType === 'folder') {
    return getFolderMention(
      {
        id: entityId,
        name: folder.name,
        label: folder.label,
        folderType: folder.folderType || '',
        path: folder.path,
      },
      folderTypes,
    )
  }
  if (entityType === 'task' && task) {
    const taskType = getType(taskTypes, task.taskType)
    const label = task.label || task.name
    return {
      type: 'task',
      id: entityId,
      label,
      mentionLabel: `${folderName(folder.path)}/${label}`,
      context: shortPath(folder.path),
      icon: taskType?.icon || getEntityTypeIcon('task'),
      color: taskType?.color || undefined,
    }
  }
  if (entityType === 'version' && version && product) {
    const name = getVersionName(version.version)
    const context = `${folderName(folder.path)}/${product.name}`
    return {
      type: 'version',
      id: entityId,
      label: name,
      context,
      mentionLabel: `${context}/${name}`,
      icon: getType(productTypes, product.productType)?.icon || getEntityTypeIcon('version'),
    }
  }
  return null
}

const SEARCH_TYPES: ProjectSearchPickEntityType[] = ['task', 'folder', 'version']

// every searchable type, unless a picker filter picks one (users and teams are not searched)
const getSearchTypes = ({ filter }: MentionQuery): ProjectSearchPickEntityType[] =>
  filter ? SEARCH_TYPES.filter((type) => type === filter) : SEARCH_TYPES

// mentions of entities of a type by id, in the order of the ids, missing ones left out
export type ProjectMentionLookup = (
  type: MentionSearchType,
  ids: string[],
) => Promise<MentionItem[]>

/**
 * The mentions of the project beyond the suggestions of the entity.
 * `search`: the project search of the picker, Power Pack's `mentionSearch` module, a power
 * feature. `undefined` without a licence or the module: the picker then lists only the
 * users, teams, tasks and versions next to the entity, and folders and the entity picker are off.
 * Every word has to match: `sh010 render v3` (or `sh010/render/v3`) finds version 3 of a render
 * product in sh010. The best `SEARCH_LIMIT` of `SEARCH_LIMIT` per type are returned.
 * `lookup`: the mentions of picked or linked entities by id, for everyone.
 * `power`: the other power features of mentions are on (browse, folders, dropped table rows).
 */
export const useProjectMentions = ({
  projectName,
  folderTypes,
  taskTypes,
  productTypes,
}: ProjectMentionSearchOptions): {
  search?: MentionSource['search']
  lookup?: ProjectMentionLookup
  power: boolean
} => {
  const dispatch = useDispatch<ThunkDispatch<unknown, unknown, UnknownAction>>()
  const hasPowerLicense = useHasPowerLicense()
  const [projectSearch] = useLoadModule<ProjectEntitySearch | null>({
    addon: 'powerpack',
    remote: 'powerpack',
    module: 'mentionSearch',
    requireListed: true,
    fallback: null,
    skip: !hasPowerLicense,
  })
  // the loaded module stays after a licence change, the licence still gates it
  const runSearch = hasPowerLicense ? projectSearch : null
  const search = useCallback(
    async (query: MentionQuery, signal: AbortSignal): Promise<MentionItem[]> => {
      const entityTypes = getSearchTypes(query)
      if (!runSearch || !projectName || !entityTypes.length) return []

      const terms = query.search.split(/[\s/]+/).filter(Boolean)
      if (terms.join('').length < MIN_SEARCH_LENGTH) return []

      const results = await runSearch({
        projectName,
        text: terms.map(toSearchTerm).join(' '),
        entityTypes,
        limit: SEARCH_LIMIT,
        signal,
      })

      const items = results
        .filter((result) => entityTypes.includes(result.entityType))
        .map((result) => toMentionItem(result, { folderTypes, taskTypes, productTypes }))
        .filter((item): item is MentionItem => !!item)

      // best match of the last term first, keeping the search's order otherwise
      const lastTerm = terms[terms.length - 1] ?? ''
      return matchSorter(items, lastTerm, {
        keys: ['label', 'context'],
        threshold: rankings.NO_MATCH,
        baseSort: (a, b) => a.index - b.index,
      }).slice(0, SEARCH_LIMIT)
    },
    [runSearch, projectName, folderTypes, taskTypes, productTypes],
  )

  // not a lazy query hook: its next call would cancel a lookup still running
  const lookup = useCallback<ProjectMentionLookup>(
    async (type, ids) => {
      if (!projectName || !ids.length) return []
      const result = await dispatch(
        mentionSearchQueries.endpoints.searchMentionEntities.initiate(
          { projectName, ids, types: [type], first: ids.length },
          { subscribe: false, forceRefetch: true },
        ),
      ).unwrap()
      return getEntityMentionItems(result, { folderTypes, taskTypes, productTypes }).sort(
        (a, b) => ids.indexOf(a.id) - ids.indexOf(b.id),
      )
    },
    [projectName, folderTypes, taskTypes, productTypes, dispatch],
  )

  if (!projectName) return { power: false }
  return { search: runSearch ? search : undefined, lookup, power: hasPowerLicense }
}
