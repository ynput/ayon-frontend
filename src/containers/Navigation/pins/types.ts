/**
 * AYON's pages whose saved views can be pinned as tabs, by view type: a project's (`project`), and
 * Home's (`studio`). Addon pages with a view type at Home join them (`PinPage`).
 */
export const PINNED_PAGES = {
  overview: { module: 'overview', icon: 'table_rows', context: 'project' },
  versions: { module: 'products', icon: 'layers', context: 'project' },
  lists: { module: 'lists', icon: 'list', context: 'project' },
  reviews: { module: 'reviews', icon: 'play_circle', context: 'project' },
  'projects-overview': { module: 'projects', icon: 'folder_copy', context: 'studio' },
} as const

/** A page whose saved views pin as tabs, in the context on screen (a project, or Home). */
export interface PinPage {
  viewType: string
  /** the page's tab: a pinned tab sits after it and links to `…/<module>?view=<id>` */
  module: string
  /** the pinned tab's icon; its sidebar item's when not set (an addon page) */
  icon?: string
}

/** AYON's own pinnable pages in a project (with its name), or at Home (without). */
export const builtInPinPages = (projectName?: string): PinPage[] =>
  Object.entries(PINNED_PAGES)
    .filter(([, page]) => page.context === (projectName ? 'project' : 'studio'))
    .map(([viewType, { module, icon }]) => ({ viewType, module, icon }))

/** A saved view pinned as a tab in a project's tab row, or Home's. */
export interface PinnedView {
  /** the view's id */
  id: string
  viewType: string
  /** where the view is stored; a project view is pinned in its project only */
  scope?: 'project' | 'studio'
  projectName?: string
}
