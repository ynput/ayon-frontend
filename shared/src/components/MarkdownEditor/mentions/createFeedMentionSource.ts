import { createElement } from 'react'
import { rankings } from 'match-sorter'
import type { EntityMentionSuggestions, MentionSearchType } from '@shared/api'
import type { ProjectContextValue } from '@shared/context'
import type { TaskType } from '@shared/containers/ProjectTreeTable/types/project'
import getMentionOptions from '@shared/containers/Feed/mentionHelpers/getMentionOptions'
import getMentionUsers from '@shared/containers/Feed/mentionHelpers/getMentionUsers'
import getMentionTasks from '@shared/containers/Feed/mentionHelpers/getMentionTasks'
import getMentionVersions from '@shared/containers/Feed/mentionHelpers/getMentionVersions'
import type { MentionItem, MentionSource } from '../types'
import type { ProjectMentionLookup } from './useProjectMentionSearch'
import { MentionEntityPicker } from './MentionEntityPicker'

interface FeedMentionSourceOptions {
  suggestions?: EntityMentionSuggestions
  project?: Pick<ProjectContextValue, 'productTypes'>
  taskTypes?: TaskType[]
  // search beyond the suggestions, see `useProjectMentions`
  search?: MentionSource['search']
  // the project of the entities: turns pasted links to its entities into mentions, see
  // `useProjectMentions`
  projectName?: string
  lookup?: ProjectMentionLookup
  // the power features: folders, the entity picker of the filtered type, dropped table rows
  power?: boolean
}

// entity types the picker can browse and pasted links can mention
const ENTITY_TYPES: MentionSearchType[] = ['folder', 'task', 'version']

// filter chips of the picker, the ids are the mention types. Folders only come from the project
// search and the entity picker, power features.
const FILTERS = [
  { id: 'user', icon: 'person', tooltip: 'Filter users' },
  { id: 'team', icon: 'group', tooltip: 'Filter teams' },
  { id: 'task', icon: 'check_circle', tooltip: 'Filter tasks' },
  { id: 'folder', icon: 'folder', tooltip: 'Filter folders', power: true },
  { id: 'version', icon: 'layers', tooltip: 'Filter versions' },
]

const isMentionItem = (option: unknown): option is MentionItem => !!option

// the first of each list, then the second of each, ... so every type shows within the limit
const interleave = <T>(...lists: T[][]): T[] => {
  const longest = Math.max(0, ...lists.map((list) => list.length))
  const merged: T[] = []
  for (let i = 0; i < longest; i++) lists.forEach((list) => list[i] && merged.push(list[i]))
  return merged
}

/**
 * Mention source backed by the activity feed's mention suggestions (`useGetEntityMentionsQuery`),
 * using the same option builders and sorting as the legacy comment input. One `@` lists users,
 * teams, tasks and versions next to the entity, plus the project search results (folders too)
 * when `search` is set. Pasted links become mentions for everyone, `power` adds folders, the
 * entity picker and dropped table rows.
 */
export const createFeedMentionSource = ({
  suggestions = {},
  // version options read the product types
  project = { productTypes: [] },
  taskTypes = [],
  search,
  projectName,
  lookup,
  power = false,
}: FeedMentionSourceOptions): MentionSource => ({
  triggers: ['@'],
  config: {
    '@': {
      title: '@ Mention',
      noun: 'result',
      filters: FILTERS.filter((filter) => power || !filter.power).map(({ id, icon, tooltip }) => ({
        id,
        icon,
        tooltip,
      })),
    },
  },
  search,
  drop: power,
  browse:
    power && projectName && lookup
      ? {
          types: ENTITY_TYPES,
          render: (props) => createElement(MentionEntityPicker, { ...props, projectName, lookup }),
        }
      : undefined,
  resolve:
    projectName && lookup
      ? async (refs) => {
          // one lookup per type, links to other projects stay links
          const found = new Map<string, MentionItem>()
          await Promise.all(
            ENTITY_TYPES.map(async (type) => {
              const ids = refs
                .filter((ref) => ref.type === type && ref.projectName === projectName)
                .map((ref) => ref.id)
              if (!ids.length) return
              for (const item of await lookup(type, ids)) found.set(`${type}:${item.id}`, item)
            }),
          )
          return refs.map((ref) =>
            ref.projectName === projectName ? found.get(`${ref.type}:${ref.id}`) ?? null : null,
          )
        }
      : undefined,
  getOptions: ({ search: text, filter }) => {
    const users = getMentionUsers(suggestions.users, suggestions.teams)
    const tasks = getMentionTasks(suggestions.tasks, taskTypes)
    const versions = getMentionVersions(suggestions.versions, project as ProjectContextValue)
    // the helper understands `team:` / `task:` ... prefixes
    const prefix = filter ? `${filter}:` : ''

    // nothing typed: the types take turns, sibling tasks first, each in its own order
    if (!text) {
      return interleave(
        getMentionOptions('@@@', { '@@@': () => tasks }, prefix || undefined),
        getMentionOptions('@', { '@': () => users }, prefix || undefined),
        getMentionOptions('@@', { '@@': () => versions }, prefix || undefined),
      ).filter(isMentionItem)
    }

    // best matches first, whatever the type. Only real matches (down to acronyms): loose fuzzy
    // ones would keep a sentence typed after `@` matching, and push project results out.
    return getMentionOptions(
      '@',
      { '@': () => [...tasks, ...users, ...versions] },
      prefix + text,
      rankings.ACRONYM,
    ).filter(isMentionItem)
  },
})
