// One helper per slot, so a manifest reads as a list of places:
//   projectPage({ id: 'budget', title: 'Budget', component: () => import('./BudgetPage') })
// Each is `contribute(<slot>, ...)` with the slot's types.
import { contribute } from './contributions'
import type { ContributionFields } from './contributions'

/** A tab on the project page, at `/projects/<project>/<id>`. */
export const projectPage = (page: ContributionFields<'project.page'>) =>
  contribute('project.page', page)

/** A tab on the dashboard, at `/dashboard/<id>`. */
export const studioPage = (page: ContributionFields<'studio.page'>) =>
  contribute('studio.page', page)

/** A full-page view of a project, at `/projects/<project>/<path>`, without AYON's header. */
export const projectRoute = (route: ContributionFields<'project.route'>) =>
  contribute('project.route', route)

/** A full-page view at studio level, at `/<path>`, without AYON's header. */
export const studioRoute = (route: ContributionFields<'studio.route'>) =>
  contribute('studio.route', route)

/** A tab in the details panel, for the entity types it lists. */
export const detailsPanelTab = (tab: ContributionFields<'detailsPanel.tab'>) =>
  contribute('detailsPanel.tab', tab)

// a menu item opening a `dialog` needs version 2 of its slot: an older AYON skips it
const withDialogVersion = <T extends { dialog?: unknown }>(item: T) =>
  item.dialog ? { ...item, slotVersion: 2 } : item

/**
 * An item in the details panel's "more" menu, for the entity types it lists: runs code or opens a
 * dialog.
 */
export const detailsPanelMenuItem = (item: ContributionFields<'detailsPanel.menuItem'>) =>
  contribute('detailsPanel.menuItem', withDialogVersion(item))

/**
 * An item in the "more" menu of the details panel's Activity tab, or a button in its header
 * (`pinned`), for the entity types it lists: navigates, runs code, or opens a dialog, menu or
 * popover. Its code gets the feed's filter.
 */
export const activityFeedHeaderItem = (item: ContributionFields<'activityFeed.headerItem'>) =>
  contribute('activityFeed.headerItem', item)

/**
 * A tab in a list's details panel (Lists and Reviews pages, a review session in Review): on every
 * list, or the `entityListTypes` listed (version 2 of the slot, so an older AYON skips the tab).
 */
export const listDetailsTab = (tab: ContributionFields<'listDetails.tab'>) =>
  contribute('listDetails.tab', tab.entityListTypes ? { ...tab, slotVersion: 2 } : tab)

/**
 * An item in the project tables' right-click menu, acting on the selected entities: runs code or
 * opens a dialog.
 */
export const entityMenuItem = (item: ContributionFields<'entityMenuItem'>) =>
  contribute('entityMenuItem', withDialogVersion(item))

/**
 * An item in the project list's right-click menu and/or "more" dropdown (`in`): runs code or opens
 * a dialog; `pinned` makes it a button in the header as well.
 */
export const projectListMenuItem = (item: ContributionFields<'projectList.menuItem'>) =>
  contribute('projectList.menuItem', withDialogVersion(item))

/**
 * An item in the lists panel's right-click menu and/or "more" dropdown (`in`), on the Lists and
 * Reviews pages, for every list type or the `entityListTypes` listed: runs code or opens a dialog;
 * `pinned` makes it a button in the header as well.
 */
export const listsMenuItem = (item: ContributionFields<'lists.menuItem'>) =>
  contribute('lists.menuItem', withDialogVersion(item))

/**
 * An item in the slicer's right-click menu and/or panel "more" dropdown (`in`): runs code or opens a
 * dialog; `pinned` makes it a button in the panel's header as well.
 */
export const slicerMenuItem = (item: ContributionFields<'slicer.menuItem'>) =>
  contribute('slicer.menuItem', withDialogVersion(item))

/** A button in the project tables' toolbar: navigates, runs code, or opens a dialog, menu or popover. */
export const projectTableToolbarItem = (item: ContributionFields<'projectTable.toolbarItem'>) =>
  contribute('projectTable.toolbarItem', item)

/** An item in a project table column's "more" menu: runs code or opens a dialog for the column. */
export const projectTableColumnMenuItem = (
  item: ContributionFields<'projectTable.columnMenuItem'>,
) => contribute('projectTable.columnMenuItem', item)

/** A section in the project tables' Customize panel. */
export const projectTableCustomizeSection = (
  section: ContributionFields<'projectTable.customizeSection'>,
) => contribute('projectTable.customizeSection', section)

/**
 * A read-only column in the project tables. Its values come from `fetchValues`; list the cache
 * tags they depend on in `providesTags` and invalidating one (your mutations' `invalidatesTags`,
 * or AYON's) fetches them again, with no `refreshTableColumn` call.
 */
export const tableColumn = (column: ContributionFields<'tableColumn'>) =>
  contribute('tableColumn', column)

/** A button in the main header: navigates, runs code, or opens a dialog, menu or popover. */
export const headerItem = (item: ContributionFields<'header.item'>) =>
  contribute('header.item', item)

/** A keyboard shortcut on the cells of AYON's tables, acting on the selected rows. */
export const tableShortcut = (shortcut: ContributionFields<'table.shortcut'>) =>
  contribute('table.shortcut', shortcut)

/** Code with no UI that runs while AYON is open: a component mounted once for the whole app. */
export const appService = (service: ContributionFields<'app.service'>) =>
  contribute('app.service', service)

/** A section in the user details panel (Settings → Users), for the selected users. */
export const userDetailsSection = (section: ContributionFields<'userDetails.section'>) =>
  contribute('userDetails.section', section)

/**
 * An item in the user details panel's "more" menu (Settings → Users) and/or the users table's
 * right-click menu (`in`), for the selected users.
 */
export const userDetailsMenuItem = (item: ContributionFields<'userDetails.menuItem'>) =>
  contribute('userDetails.menuItem', item)

/** A section on the signed-in user's profile page (Account → Profile). */
export const profileSection = (section: ContributionFields<'profile.section'>) =>
  contribute('profile.section', section)

/** A section above the settings in the settings editor. */
export const addonSettingsSection = (section: ContributionFields<'addonSettings.section'>) =>
  contribute('addonSettings.section', section)

/** A tab in the settings editor's side panel, before its "Changes" tab. */
export const addonSettingsTab = (tab: ContributionFields<'addonSettings.tab'>) =>
  contribute('addonSettings.tab', tab)

/** A section on the Bundles page: a row below the selected bundle's toolbar. */
export const bundlesSection = (section: ContributionFields<'bundles.section'>) =>
  contribute('bundles.section', section)

/** A project search that picks entities instead of opening them: the entity picker's search. */
export const projectSearchPick = (search: ContributionFields<'projectSearch.pick'>) =>
  contribute('projectSearch.pick', search)
