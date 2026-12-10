import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { FC, ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import type { PinnableView } from '@shared/containers/Views'
import { usePowerpack, useRemoteModules } from '@shared/context'
import { getRequestErrorString } from '@shared/util'
import { useLoadModule } from '@shared/hooks/useLoadModule'
import { useAppDispatch, type AppDispatch } from '@state/store'
import type { NavLayout } from './types'
import type { PinnedView } from './pins/types'

/**
 * The navigation can be arranged by an addon's `NavigationLayouts` module: which arrangement
 * applies, editing it and its pinned views are the module's. The navigation only shows what it
 * hands over (`arrange.ts`) and offers its controls (the eye, dragging) while it edits. Without
 * the module the navigation is as AYON lays it out, with nothing to edit.
 */

/** A sidebar entry as shown while editing, top down: in a group (its id), or not. */
export interface RailRow {
  id: string
  folder?: string
}

/** What the controls on the sidebar and the tab rows do while the arrangement is edited. */
export interface NavArrangementEdit {
  /** shows a sidebar item again, or hides it */
  toggleItem: (id: string) => void
  /** drops a sidebar item or divider (of `rowIds`, the sidebar's entries as shown) on `overId` */
  moveItem: (rowIds: string[], id: string, overId: string) => void
  /**
   * Drops a sidebar item, group or divider (of `rows`, the sidebar as shown, a group's items
   * included) before or after `overId`, or into it: an item dropped into an item makes a group of
   * the two, into a group (or one of its items) joins it. An item dragged out of its group leaves
   * it; a group left empty goes. Without it, entries only reorder (`moveItem`).
   */
  placeItem?: (
    rows: RailRow[],
    id: string,
    overId: string,
    where: 'before' | 'after' | 'into',
  ) => void
  /** names a group */
  renameFolder?: (id: string, label: string) => void
  /** puts a group's items back on the sidebar, where the group was */
  ungroup?: (id: string) => void
  /** adds a divider at the end of the sidebar, to be dragged into place */
  addDivider: (rowIds: string[]) => void
  removeDivider: (rowIds: string[], id: string) => void
  /** shows a tab of an item's row again, or hides it */
  toggleTab: (itemId: string, tabId: string) => void
  /** drops a tab of an item's row (`rowIds`, as shown) on `overId` */
  moveTab: (itemId: string, rowIds: string[], id: string, overId: string) => void
  /** moves an admin page between the sidebar and the Admin menu */
  togglePromoted: (id: string) => void
  /** drops an admin page on the sidebar where another one is */
  movePromoted: (id: string, overId: string) => void
}

/**
 * The saved views pinned as tabs, and changing them. Each change says when it failed, and resolves
 * `false` when it wasn't made: outside editing the module may ask to edit the arrangement first,
 * and the user may decline.
 */
export interface NavPins {
  /** in pin order; a project view's pin shows in its project only */
  list: PinnedView[]
  /** changes can be made (they wait for the arrangement to load) */
  ready: boolean
  /** pins the view at the end, or unpins it: in the project, or at Home without one */
  toggle: (view: PinnableView, projectName?: string) => Promise<unknown>
  unpin: (id: string) => Promise<unknown>
  /** points a pin at another view (after Save as new), in the same place */
  repoint: (id: string, view: PinnedView) => Promise<unknown>
}

/** The arrangement for the context on screen (the open project, or Home). */
export interface NavArrangementState {
  /** what the navigation shows (while it is edited, the edit) */
  layout: NavLayout
  /** which arrangement it is: another one applying is a switch (the rail leaves a page it hides) */
  id?: string
  /** everything that decides it has answered: before, a change isn't a switch */
  ready: boolean
  /**
   * the first arrangement is still coming (set by the host): the sidebar waits with its items, so
   * they don't jump into place when it arrives
   */
  pending?: boolean
  /** starts editing it; missing while that can't start */
  customize?: () => void
  /** while it is edited */
  edit?: NavArrangementEdit
  /** its pinned views */
  pins?: NavPins
}

/** What the host hands the module. */
export interface NavArrangementProviderProps {
  /** the open project, if any: the context is its, else Home's */
  projectName?: string
  /** reports the arrangement each time it changes, and `null` when the module goes */
  onChange: (state: NavArrangementState | null) => void
  /** AYON's notifications (a module's own wouldn't show) */
  toast: typeof toast
  /** the app's store, for the views dialogs */
  dispatch: AppDispatch
  /** the app's router (a module's own isn't it) */
  navigate: (to: string) => void
}

const UNARRANGED: NavArrangementState = { layout: {}, ready: false }

const NavArrangementContext = createContext<NavArrangementState>(UNARRANGED)

/** The arrangement for the context on screen; as AYON lays it out when no module arranges it. */
export const useNavArrangement = () => useContext(NavArrangementContext)

/**
 * A tab row's controls while the arrangement is edited: what it hides, hiding, dropping. A pinned
 * tab is never hidden: it is pinned and shows, or it is unpinned (into the edit, so Cancel keeps it).
 */
export interface TabRowEdit {
  hidden: string[]
  toggle: (id: string) => void
  reorder: (rowIds: string[], id: string, overId: string) => void
  /** unpins a pinned tab's view */
  unpin: (viewId: string) => void
}

/** The controls for an item's tab row while the arrangement is edited; none otherwise. */
export const useTabRowEdit = (itemId: string): TabRowEdit | undefined => {
  const { layout, edit, pins } = useNavArrangement()
  const hidden = layout.tabs?.[itemId]?.hidden
  return useMemo(
    () =>
      edit
        ? {
            hidden: hidden ?? [],
            toggle: (id) => edit.toggleTab(itemId, id),
            reorder: (rowIds, id, overId) => edit.moveTab(itemId, rowIds, id, overId),
            unpin: (viewId) =>
              void pins
                ?.unpin(viewId)
                .catch((error) =>
                  toast.error(`Couldn't change your pinned tabs: ${getRequestErrorString(error)}`),
                ),
          }
        : undefined,
    [edit, hidden, itemId, pins],
  )
}

/** the open project, from the route */
const projectFromPath = (pathname: string) => {
  const match = pathname.match(/^\/projects\/([^/]+)/)
  return match ? decodeURIComponent(match[1]) : undefined
}

// How the last arrangement looked (each context's tint), so the sidebar has its colour before the
// module has loaded (it doesn't jump). Kept in this browser only.
const LOOK_KEY = 'nav-arrangement-look'
type Look = { tint?: Partial<Record<'project' | 'studio', string>> }
const readLook = (): Look => {
  try {
    return JSON.parse(localStorage.getItem(LOOK_KEY) ?? '{}') ?? {}
  } catch {
    return {}
  }
}
const keepLook = (look: Look) => {
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(look))
  } catch {
    // not kept: the sidebar may change once the module has loaded
  }
}

const NoModule: FC<NavArrangementProviderProps> = () => null

// the longest the sidebar waits for the first arrangement before showing AYON's (ms)
const FIRST_ARRANGEMENT_WAIT = 4000

/**
 * Hands the navigation the arrangement from the addon's module, when there is one: in the app
 * shell, around the top bar, the sidebar and the pages. The module renders its own controls (an
 * editing panel) here too.
 */
export const NavArrangementHost = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation()
  const projectName = projectFromPath(pathname)
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const { powerLicense, storedLicense, isLoading: isLoadingLicense } = usePowerpack()
  const { modules, isLoading: isLoadingModules } = useRemoteModules()
  const provided = modules.some(
    (addon) =>
      addon.addonName === 'powerpack' && addon.modules.views?.includes('NavigationLayouts'),
  )
  const [Module, { isLoading: isLoadingModule, isLoaded: moduleLoaded }] = useLoadModule({
    addon: 'powerpack',
    remote: 'views',
    module: 'NavigationLayouts',
    fallback: NoModule,
    skip: !provided || !powerLicense,
  })

  const [state, setState] = useState<NavArrangementState | null>(null)
  // while it is edited the page fades behind the editing panel (#root.nav-editing), so what the
  // edit changes stands out: the sidebar and the top bar with the page's tabs (Milan, 2026-12-10)
  const editing = !!state?.edit
  useEffect(() => {
    if (!editing) return
    const root = document.getElementById('root')
    root?.classList.add('nav-editing')
    return () => root?.classList.remove('nav-editing')
  }, [editing])
  const context = projectName ? 'project' : 'studio'
  const [look, setLook] = useState(readLook)
  useEffect(() => {
    if (!state?.ready) return
    setLook((before) => {
      const next = { tint: { ...before.tint, [context]: state.layout.tint } }
      keepLook(next)
      return next
    })
  }, [state, context])

  // while the module may still come: as the last arrangement looked
  const licensed = powerLicense || (isLoadingLicense && !!storedLicense)
  const expected = licensed && (isLoadingModules || provided)

  // The sidebar shows its items once the first arrangement is there (review, 2026-12-07), or
  // when none will come: no licence or module after all, the module failed to load, or it took
  // too long. Only the first: later ones (another project) don't hide the items again.
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setWaited(true), FIRST_ARRANGEMENT_WAIT)
    return () => window.clearTimeout(timer)
  }, [])
  // a load that started and ended without the module (right after the licence check the loader
  // reports neither loading nor loaded for a moment: that isn't a failure)
  const [triedModule, setTriedModule] = useState(false)
  useEffect(() => {
    if (powerLicense && isLoadingModule) setTriedModule(true)
  }, [powerLicense, isLoadingModule])
  const failed = triedModule && !isLoadingModule && !moduleLoaded
  const arrived = !!state?.ready || !expected || failed || waited
  const [shown, setShown] = useState(arrived)
  useEffect(() => {
    if (arrived) setShown(true)
  }, [arrived])
  const pending = !shown && !arrived

  const value = useMemo<NavArrangementState>(() => {
    const current =
      state ?? (expected ? { layout: { tint: look.tint?.[context] }, ready: false } : UNARRANGED)
    return pending ? { ...current, pending } : current
  }, [state, expected, look, context, pending])

  return (
    <NavArrangementContext.Provider value={value}>
      {children}
      {provided && powerLicense && (
        <Module
          projectName={projectName}
          onChange={setState}
          toast={toast}
          dispatch={dispatch}
          navigate={navigate}
        />
      )}
    </NavArrangementContext.Provider>
  )
}
