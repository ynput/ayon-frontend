import { useCallback, useContext, useRef } from 'react'
import { matchSorter, rankings } from 'match-sorter'
import {
  useContributions,
  type AnyContribution,
  type ProjectSearchPickEntityType,
  type ProjectSearchPickResult,
} from '@ynput/ayon-addon'
import { loadPiece, pieceContext } from '@ynput/ayon-addon/host'
import type { MentionFolder } from '@shared/api'
import { PowerpackContext } from '@shared/context/powerpack/PowerpackContextInstance'
import { getVersionName } from '@shared/containers/EntityPickerDialog/util/searchResultToLink'
import { getEntityTypeIcon } from '@shared/util'
import type { MentionItem, MentionQuery, MentionSource } from '../types'

// search results shown at once
const SEARCH_LIMIT = 5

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
  folder: MentionFolder,
  folderTypes?: TypeIcon[],
): MentionItem & { keywords: string[] } => ({
  type: 'folder',
  id: folder.id,
  label: folder.label || folder.name,
  context: shortPath(parentPath(folder.path)) || undefined,
  icon: getType(folderTypes, folder.folderType)?.icon || getEntityTypeIcon('folder'),
  keywords: [folder.name, folder.label || '', folder.path],
})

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

/**
 * The project search of the mention picker, from an addon's `projectSearch.query` contribution
 * (Power Pack's is a power feature). `undefined` without one: the picker then lists only the
 * entities next to the one being written about.
 * Every word has to match: `sh010 render v3` (or `sh010/render/v3`) finds version 3 of a render
 * product in sh010. The best `SEARCH_LIMIT` of `SEARCH_LIMIT` per type are returned.
 */
export const useProjectMentionSearch = ({
  projectName,
  folderTypes,
  taskTypes,
  productTypes,
}: ProjectMentionSearchOptions): MentionSource['search'] => {
  const { contributions } = useContributions('projectSearch.query')
  // not `usePowerpack`: editors also render outside the provider, with no power features there
  const powerpack = useContext(PowerpackContext)
  const hasPowerLicense = !!powerpack?.powerLicense && !powerpack.isLoading
  const contribution = contributions.find((item) => !item.powerFeature || hasPowerLicense)
  // only the latest search runs, the picker shows only its results
  const running = useRef<AbortController>()

  const search = useCallback(
    async (query: MentionQuery): Promise<MentionItem[]> => {
      const entityTypes = getSearchTypes(query)
      if (!contribution || !projectName || !entityTypes.length) return []

      const terms = query.search.split(/[\s/]+/).filter(Boolean)
      running.current?.abort()
      const controller = new AbortController()
      running.current = controller

      const run = await loadPiece(contribution.search)
      const results = await run(
        pieceContext(contribution as unknown as AnyContribution, {
          projectName,
          text: terms.map(toSearchTerm).join(' '),
          entityTypes,
          limit: SEARCH_LIMIT,
          signal: controller.signal,
        }) as Parameters<typeof run>[0],
      )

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
    [contribution, projectName, folderTypes, taskTypes, productTypes],
  )

  return projectName && contribution ? search : undefined
}
