import type { BaseActionManifest } from '@shared/api'

// hardcoded for now, other categories follow in alphabetical order
const CATEGORY_ORDER = ['application', 'admin', 'workflow']

export type ActionGroup = { category: string; actions: BaseActionManifest[] }

// what the server gives an action without an order
const DEFAULT_ORDER = 100

/**
 * Actions by category, in the order the categories are shown. In a category, by the `order` their
 * addon gives them, else as the server lists them: applications as set in their addon's settings,
 * then the terminal.
 */
export const groupActionsByCategory = (actions: BaseActionManifest[]): ActionGroup[] => {
  const groups = new Map<string, BaseActionManifest[]>()
  const sorted = [...actions].sort(
    (a, b) => (a.order ?? DEFAULT_ORDER) - (b.order ?? DEFAULT_ORDER),
  )
  for (const action of sorted) {
    const category = action.category || 'uncategorized'
    groups.set(category, [...(groups.get(category) || []), action])
  }
  const unordered = [...groups.keys()]
    .filter((category) => !CATEGORY_ORDER.includes(category))
    .sort((a, b) => a.localeCompare(b))
  return [...CATEGORY_ORDER, ...unordered].flatMap((category) => {
    const grouped = groups.get(category)
    return grouped ? [{ category, actions: grouped }] : []
  })
}

export const getActionLabel = ({ groupLabel, label }: BaseActionManifest) =>
  groupLabel ? `${groupLabel} ${label}` : label

/**
 * The Review addon's "Open in review", "Create new review session" and "Add to review session" for
 * folders, tasks and versions: the "Review" menu item has them. Its other actions (of a list) are
 * only actions.
 */
export const isReviewMenuAction = ({ addonName, identifier }: BaseActionManifest) =>
  addonName === 'review' &&
  /^review-(create-session|save-session|add-to-session)-from-(folder|task|version)s$/.test(
    identifier,
  )

/** The Applications addon's actions that open a task in an application ("Open with"). */
export const isOpenWithAction = ({ addonName, identifier }: BaseActionManifest) =>
  addonName === 'applications' && identifier.startsWith('application.')
