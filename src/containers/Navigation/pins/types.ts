/**
 * The pages whose saved views can be pinned as tabs, by view type: a project's (`project`), and
 * Home's (`studio`).
 */
export const PINNED_PAGES = {
  overview: { module: 'overview', icon: 'table_rows', context: 'project' },
  versions: { module: 'products', icon: 'layers', context: 'project' },
  lists: { module: 'lists', icon: 'list', context: 'project' },
  reviews: { module: 'reviews', icon: 'play_circle', context: 'project' },
  'projects-overview': { module: 'projects', icon: 'folder_copy', context: 'studio' },
} as const

export type PinnableViewType = keyof typeof PINNED_PAGES

export const isPinnableViewType = (viewType?: string): viewType is PinnableViewType =>
  !!viewType && viewType in PINNED_PAGES

/** The view types whose saved views pin in a project (with its name), or at Home (without). */
export const pinnableViewTypes = (projectName?: string): PinnableViewType[] =>
  (Object.keys(PINNED_PAGES) as PinnableViewType[]).filter(
    (viewType) => PINNED_PAGES[viewType].context === (projectName ? 'project' : 'studio'),
  )

/** A saved view pinned as a tab in a project's tab row, or Home's. */
export interface PinnedView {
  /** the view's id */
  id: string
  viewType: PinnableViewType
  /** where the view is stored; a project view is pinned in its project only */
  scope?: 'project' | 'studio'
  projectName?: string
}
