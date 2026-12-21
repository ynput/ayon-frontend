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

/**
 * A view AYON ships as a tab of its page. Not a saved view: its settings are worked out for the
 * project it opens in, and it needs no arrangement, so everyone has the tab.
 */
export interface BuiltInView {
  /** the `view` parameter that opens it */
  id: string
  viewType: string
  /** the page it opens on */
  module: string
  label: string
  /**
   * the tab's id in an arrangement: the module of the page it took over from, so an arrangement
   * that hid or moved that page's tab does the same to this one
   */
  tabId: string
}

/** The Overview as the Task progress page showed a project: folders by task type. */
export const TASK_PROGRESS_VIEW: BuiltInView = {
  id: 'task-progress',
  viewType: 'overview',
  module: PINNED_PAGES.overview.module,
  label: 'Task progress',
  tabId: 'tasks',
}

export const BUILT_IN_VIEWS: BuiltInView[] = [TASK_PROGRESS_VIEW]

export const findBuiltInView = (viewType?: string, id?: string | null) =>
  BUILT_IN_VIEWS.find((view) => view.id === id && view.viewType === viewType)

/** A built-in view's changes are kept per project: its settings are the project's own. */
export const builtInDraftId = (view: BuiltInView, projectName: string) =>
  `${view.id}@${projectName}`
