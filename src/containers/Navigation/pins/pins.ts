import type { ViewListItemModel } from '@shared/api'
import type { NavLinkItem } from '@containers/header/AppNavLinks'
import type { ViewSettings } from '@shared/containers/Views'
import type { PinPage, PinnedView } from './types'

export interface VisiblePin {
  pin: PinnedView
  view: ViewListItemModel
  /** the page it pins from */
  page: PinPage
}

/**
 * The pins the user gets a tab for in this project (or at Home, without one): views of its pages
 * (`pages`: a pin of a page that isn't here, an addon that isn't installed, has none) they can
 * read (the views list holds only those) and, for a project view, only in its project.
 */
export const visiblePins = (
  pins: PinnedView[],
  readable: Partial<Record<string, ViewListItemModel[]>>,
  pages: PinPage[],
  projectName?: string,
): VisiblePin[] =>
  pins.flatMap((pin) => {
    // two pages with one view type: the first
    const page = pages.find((item) => item.viewType === pin.viewType)
    if (!page) return []
    if (pin.scope === 'project' && pin.projectName !== projectName) return []
    const view = readable[pin.viewType]?.find((item) => item.id === pin.id)
    return view ? [{ pin, view, page }] : []
  })

/** A page's link in the project (or at Home, without one). */
export const pinPagePath = (projectName: string | undefined, module: string) =>
  projectName ? `/projects/${projectName}/${module}` : `/dashboard/${module}`

/** A pinned tab's link: its page with the view applied. */
export const pinnedViewPath = (projectName: string | undefined, module: string, viewId: string) =>
  `${pinPagePath(projectName, module)}?view=${viewId}`

/** The saved settings with a draft over them; a field the draft cleared is left out. */
export const applyDraft = (saved: ViewSettings, draft?: ViewSettings): ViewSettings => {
  const result: Record<string, unknown> = { ...saved }
  Object.entries(draft ?? {}).forEach(([key, value]) => {
    if (value === null) delete result[key]
    else result[key] = value
  })
  return result as ViewSettings
}

/**
 * The tab row with each pinned view's tab right after its page's tab (and the page's other pins,
 * in pin order). A pin whose page has no tab here goes at the end.
 */
export const placePinnedTabs = (tabs: NavLinkItem[], pinned: NavLinkItem[]): NavLinkItem[] => {
  const result = [...tabs]
  pinned.forEach((tab) => {
    const page = result.findIndex((item) => !item.pinnedView && item.module === tab.module)
    if (page === -1) return result.push(tab)
    let at = page + 1
    while (result[at]?.pinnedView && result[at]?.module === tab.module) at += 1
    result.splice(at, 0, tab)
  })
  return result
}

/** What a page keeps in its URL across its tabs (its own and its pinned views): the open list. */
const PAGE_STATE_PARAMS = ['list', 'review']

/**
 * A link to a tab of the page that is open keeps the page's lasting state from the current URL
 * (`PAGE_STATE_PARAMS`), so only the view changes. One-shot parameters (a deep link to an item,
 * the selected entity) stay behind. A link to another page is left as it is.
 */
export const samePageLink = (path: string, pathname: string, search: string): string => {
  const [base, query = ''] = path.split('?')
  // the router also matches the page with a trailing slash
  const trim = (value: string) => (value.length > 1 ? value.replace(/\/+$/, '') : value)
  if (trim(base) !== trim(pathname)) return path
  const current = new URLSearchParams(search)
  const params = new URLSearchParams(query)
  PAGE_STATE_PARAMS.forEach((key) => {
    const value = current.get(key)
    if (value && !params.has(key)) params.set(key, value)
  })
  const next = params.toString()
  return next ? `${base}?${next}` : base
}
