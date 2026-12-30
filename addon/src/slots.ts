import type { ComponentType } from 'react'
import type {
  EntityListRef,
  EntityRef,
  EntityScope,
  ProjectTablePage,
  ProjectTableScope,
  PageMeta,
  ProjectPageMeta,
  ProjectFoldersScope,
  ProjectNameScope,
  ProjectScope,
  RouteMeta,
  QueryFilter,
  SlicerScope,
  UserScope,
  UsersScope,
  ViewsScope,
} from './scopes'
import { isReservedShortcut, parseShortcut } from './shortcuts'

// The slots: places in the AYON web UI that addons contribute to.
// SlotMap is the single source of truth. Each entry has the slot's version, the description the
// host reads straight from the manifest (`meta`), the context the addon's code gets (`context`)
// and the pieces of code it loads (`pieces`). SLOTS repeats what the host checks at run time.

/**
 * A piece of a contribution: a dynamic import of a file in the addon, `() => import('./NotesTab')`.
 * The build puts each piece in its own chunk, and the slot decides when it loads.
 */
export type Loader<T> = () => Promise<{ default: T }>

/**
 * Every slot this version of AYON has. Keys are slot names (`'project.page'`); each value has
 * the slot's `version`, its description fields (`meta`), the context its code gets (`context`)
 * and its pieces (`pieces`).
 */
export interface SlotMap {
  /**
   * A tab on the project page, at `/projects/<project>/<id>`. The tab shows from the
   * description; `component` loads when the page is first opened.
   */
  'project.page': {
    version: 1
    meta: ProjectPageMeta
    context: ProjectScope & SlicerScope & ProjectFoldersScope & ViewsScope
    pieces: { component: Loader<ComponentType<SlotProps<'project.page'>>> }
  }
  /**
   * A tab on the dashboard (studio level), at `/dashboard/<id>`. The tab shows from the
   * description; `component` loads when the page is first opened.
   */
  'studio.page': {
    version: 1
    meta: PageMeta
    context: StudioPageContext
    pieces: { component: Loader<ComponentType<SlotProps<'studio.page'>>> }
  }
  /**
   * A full-page view of a project, at `/projects/<project>/<path>`: AYON shows no header or tabs, so
   * the component is all there is on the page. Fill it with `height: 100%`. It has the project page's
   * providers around it (project, folders, slicer, lists, details panel). Like the project pages it is
   * for users from `EXPOSURE.user` up; `minExposureLevel: EXPOSURE.guest` opens it to guests, who may
   * not be able to read the project (`project` stays `undefined`).
   */
  'project.route': {
    version: 1
    meta: RouteMeta
    context: ProjectScope & SlicerScope & ProjectFoldersScope
    pieces: { component: Loader<ComponentType<SlotProps<'project.route'>>> }
  }
  /**
   * A full-page view at studio level, at `/<path>`: AYON shows no header or tabs, so the
   * component is all there is on the page. Fill it with `height: 100%`. It has the dashboard's
   * providers around it, so `<StudioPageLayout>` and `<ProjectList>` work.
   */
  'studio.route': {
    version: 1
    meta: RouteMeta
    context: StudioRouteContext
    pieces: { component: Loader<ComponentType<SlotProps<'studio.route'>>> }
  }
  /**
   * A button in the main header, drawn by the host like its own buttons. What a click does is the
   * addon's: navigate (`to`), run code (`run`), open a dialog (`dialog`), a menu (`menu`) or a
   * popover (`popover`); or the addon draws the item itself (`component`, loaded with the header).
   * Set exactly one, except that `component` may draw the button of a `popover`.
   */
  'header.item': {
    version: 1
    meta: HeaderItemMeta
    context: HeaderItemContext
    pieces: ButtonPieces<'header.item'>
  }
  /**
   * A tab in the details panel. The tab button shows from the description, for `entityTypes`;
   * `component` loads when the tab is first opened. AYON puts a header above it with `label` as its
   * title; `PanelTabHeader` adds a "more" menu, a search and filter bar and other content to
   * that header.
   */
  'detailsPanel.tab': {
    version: 1
    meta: DetailsPanelTabMeta
    context: DetailsPanelTabContext
    pieces: { component: Loader<ComponentType<SlotProps<'detailsPanel.tab'>>> }
  }
  /**
   * An item in the details panel's "more" menu. It shows from the description; its code loads
   * when the menu opens. A click runs code (`run`) or opens a dialog (`dialog`, version 2); set
   * exactly one.
   */
  'detailsPanel.menuItem': {
    version: 2
    meta: DetailsPanelMenuItemMeta
    context: DetailsPanelMenuItemContext
    pieces: MenuItemPieces<'detailsPanel.menuItem'>
  }
  /**
   * An item in the header of the details panel's Activity tab: in its "more" menu, or with `pinned`
   * a button next to it, drawn by the host like the header's own. It shows from the description,
   * for `entityTypes`. What a click does is the addon's: navigate (`to`), run code (`run`), open a
   * dialog (`dialog`), a menu (`menu`) or a popover (`popover`); or the addon draws the item itself
   * (`component`, loaded with the tab). Set exactly one, except that `component` may draw the
   * button of a `popover`. An item with a `menu`, `popover` or `component` is always in the header.
   */
  'activityFeed.headerItem': {
    version: 1
    meta: ActivityFeedHeaderItemMeta
    context: ActivityFeedHeaderItemContext
    pieces: ButtonPieces<'activityFeed.headerItem'>
  }
  /**
   * A tab in a list's details panel: on the Lists and Reviews pages, and in a review session's
   * sidebar in Review. The tab button shows from the description, after the panel's own tabs;
   * `component` loads when the tab is first opened. Like `detailsPanel.tab`, AYON puts a header
   * above it with `label` as its title; `PanelTabHeader` adds a "more" menu, a search and filter
   * bar and other content to that header. It shows on every list unless `entityListTypes` is set
   * (version 2).
   */
  'listDetails.tab': {
    version: 2
    meta: ListDetailsTabMeta
    context: ListDetailsTabContext
    pieces: { component: Loader<ComponentType<SlotProps<'listDetails.tab'>>> }
  }
  /**
   * An item in the project list's menus (dashboard, project menu, studio pages' ProjectList): the
   * right-click menu, the "more" dropdown, or both (`in`). It acts on the selected projects. A
   * click runs code (`run`) or opens a dialog (`dialog`, version 2); set exactly one.
   */
  'projectList.menuItem': {
    version: 2
    meta: ProjectListMenuItemMeta
    context: ProjectListMenuItemContext
    pieces: MenuItemPieces<'projectList.menuItem'>
  }
  /**
   * An item in the lists panel's menus (Lists page, Reviews page): the right-click menu, the "more"
   * dropdown, or both (`in`), for the list types it lists. It acts on the selected lists. A click
   * runs code (`run`) or opens a dialog (`dialog`, version 2); set exactly one.
   */
  'lists.menuItem': {
    version: 2
    meta: ListsMenuItemMeta
    context: ListsMenuItemContext
    pieces: MenuItemPieces<'lists.menuItem'>
  }
  /**
   * An item in the project page slicer's menus: the right-click menu, the panel's dropdown, or both
   * (`in`), for the slice types it lists. A click runs code (`run`) or opens a dialog (`dialog`,
   * version 2); set exactly one.
   */
  'slicer.menuItem': {
    version: 2
    meta: SlicerMenuItemMeta
    context: SlicerMenuItemContext
    pieces: MenuItemPieces<'slicer.menuItem'>
  }
  /**
   * An item in the right-click menu of the project tables' cells, for the selected entities. It
   * shows from the description; its code loads when the menu opens. A click runs code (`run`) or
   * opens a dialog (`dialog`, version 2); set exactly one.
   */
  entityMenuItem: {
    version: 2
    meta: EntityMenuItemMeta
    context: EntityMenuItemContext
    pieces: MenuItemPieces<'entityMenuItem'>
  }
  /**
   * A button in the project tables' toolbar, before Customize (Overview, Products, Lists), drawn
   * by the host like the toolbar's own. What a click does is the addon's: navigate (`to`), run code
   * (`run`), open a dialog (`dialog`), a menu (`menu`) or a popover (`popover`); or the addon draws
   * the item itself (`component`, loaded with the toolbar). Set exactly one, except that
   * `component` may draw the button of a `popover`.
   */
  'projectTable.toolbarItem': {
    version: 1
    meta: ProjectTableToolbarItemMeta
    context: ProjectTableToolbarItemContext
    pieces: ButtonPieces<'projectTable.toolbarItem'>
  }
  /**
   * An item in the "more" menu of a project table column's header (Overview, Products, Lists),
   * after "Group by". It shows from the description; `{column}` in the label becomes the column's
   * name (`Chart tasks by {column}`). Pressed, it runs code (`run`) or opens a dialog (`dialog`)
   * with the column and what the table shows; set exactly one.
   */
  'projectTable.columnMenuItem': {
    version: 1
    meta: ProjectTableColumnMenuItemMeta
    context: ProjectTableColumnMenuItemContext
    pieces: ProjectTableColumnMenuItemPieces
  }
  /**
   * A section in the project tables' Customize panel (Overview, Products, Lists). The entry shows
   * from the description; `component` loads when the section is opened.
   */
  'projectTable.customizeSection': {
    version: 1
    meta: ProjectTableCustomizeSectionMeta
    context: ProjectTableCustomizeSectionContext
    pieces: { component: Loader<ComponentType<SlotProps<'projectTable.customizeSection'>>> }
  }
  /**
   * A read-only column in the project tables (Overview, Products, Lists). It is in the column
   * settings from the description; `cell` and `fetchValues` load with the table. The host draws
   * the cell box (padding, selection, focus), so `cell` renders only its content; selecting, the
   * right-click menu and Copy work as in other columns. Copy takes the cell's `value` as text, or
   * the text `fetchValues` gives with `cellValue(value, { copy })`, so `value` can be data that
   * only `cell` turns into text. Not sortable, and pasting into it changes nothing. When the
   * values depend on data your mutations change, list
   * its cache tags in `providesTags` and the column refreshes itself when they are invalidated:
   * `tableColumn({ id, label, cell, fetchValues, providesTags: [{ type: 'myaddonLog', id: 'LIST' }] })`.
   */
  tableColumn: {
    version: 1
    meta: TableColumnMeta
    context: TableCellContext
    pieces: {
      cell: Loader<ComponentType<SlotProps<'tableColumn'>>>
      fetchValues?: Loader<TableColumnFetch>
    }
  }
  /**
   * A keyboard shortcut on the cells of AYON's tables: the project tables (Overview, Products,
   * Lists) and the panels' tables (slicer, project list, lists, versions). Pressed in a cell, it
   * runs code (`run`) or opens a dialog (`dialog`) with the selected rows; set exactly one. AYON's
   * own keys (arrows, Enter, Escape, Tab, Space, `r`, Delete, copy, paste, undo) can't be taken,
   * and the key does nothing while a cell is being edited.
   */
  'table.shortcut': {
    version: 1
    meta: TableShortcutMeta
    context: TableShortcutContext
    pieces: TableShortcutPieces
  }
  /**
   * A section in the user details panel (Settings → Users), below AYON's own forms, for the
   * selected users. The section shows from the description, titled like AYON's; `component`
   * loads when it is first shown. Saving is the section's own: AYON's Save button doesn't see it.
   */
  'userDetails.section': {
    version: 1
    meta: UserDetailsSectionMeta
    context: UserDetailsContext
    pieces: { component: Loader<ComponentType<SlotProps<'userDetails.section'>>> }
  }
  /**
   * An item in the user details panel's "more" menu (Settings → Users) and/or the users table's
   * right-click menu, for the selected users. It shows from the description; `run` loads when the
   * menu opens and is called on click.
   */
  'userDetails.menuItem': {
    version: 1
    meta: UserDetailsMenuItemMeta
    context: UserDetailsMenuItemContext
    pieces: { run: Loader<RunPiece<'userDetails.menuItem'>> }
  }
  /**
   * A section on the signed-in user's profile page (Account → Profile), next to AYON's profile form
   * (below it on narrow screens). The section shows from the description, titled like AYON's;
   * `component` loads when it is first shown. Saving is the section's own: AYON's "Save profile"
   * button doesn't see it.
   */
  'profile.section': {
    version: 1
    meta: ProfileSectionMeta
    context: ProfileSectionContext
    pieces: { component: Loader<ComponentType<SlotProps<'profile.section'>>> }
  }
  /**
   * A section above the settings in the settings editor (Studio settings, Project settings), for the
   * addons the editor shows, full width. `component` loads when the editor shows an addon. Site
   * settings have none.
   */
  'addonSettings.section': {
    version: 1
    meta: AddonSettingsSectionMeta
    context: AddonSettingsContext
    pieces: { component: Loader<ComponentType<SlotProps<'addonSettings.section'>>> }
  }
  /**
   * A tab in the settings editor's side panel (Studio settings, Project settings), after AYON's own
   * "Changes" tab (the unsaved changes). Like `detailsPanel.tab`, AYON puts a header above it with
   * `label` as its title;
   * `component` loads when the tab is first opened. Site settings have none.
   */
  'addonSettings.tab': {
    version: 1
    meta: AddonSettingsTabMeta
    context: AddonSettingsContext
    pieces: { component: Loader<ComponentType<SlotProps<'addonSettings.tab'>>> }
  }
  /**
   * A section on the Bundles page (Studio settings → Bundles), for the bundles selected in the
   * list: a row below the toolbar of the selected bundle, such as a history of the bundles.
   * `component` loads with the page.
   */
  'bundles.section': {
    version: 1
    meta: BundlesSectionMeta
    context: BundlesContext
    pieces: { component: Loader<ComponentType<SlotProps<'bundles.section'>>> }
  }
  /**
   * Code with no UI that runs while AYON is open, whatever the page: keeping a state, listening to
   * websocket events, registering a store listener. `component` loads at startup and is mounted
   * once for the whole app, under AYON's providers (store, router, contexts), so it can use hooks;
   * it renders nothing (`return null`). Clean up in its effects. A crash unmounts it and shows a
   * toast; the rest of AYON keeps working.
   */
  'app.service': {
    version: 1
    meta: AppServiceMeta
    context: AppServiceContext
    pieces: { component: Loader<ComponentType<SlotProps<'app.service'>>> }
  }
  /**
   * A search of one project that picks entities instead of opening them: the entity picker's search
   * bar, and the results that replace its columns while there is a query. `component` loads when
   * the picker opens. AYON uses the first contribution; without one the picker has no search bar.
   * AYON owns the query and the selection, the component draws the field, results and preview.
   */
  'projectSearch.pick': {
    version: 1
    meta: ProjectSearchPickMeta
    context: ProjectSearchPickContext
    pieces: { component: Loader<ComponentType<SlotProps<'projectSearch.pick'>>> }
  }
}

/** Description fields of the dialog the host opens for a `dialog` piece. */
export interface DialogMeta {
  /** the `dialog`'s title; the label when not set */
  dialogTitle?: string
  /** the `dialog`'s size, `md` by default */
  dialogSize?: 'sm' | 'md' | 'lg' | 'full'
  /**
   * `false`: AYON draws no header (title and close button) around the `dialog`; the piece draws
   * its own, with a close button calling `close`. Escape and a click outside still close it
   */
  dialogHeader?: boolean
  /** Provide a portal target in the fixed footer of the dialog. */
  dialogFooter?: boolean
}

/** Description fields of a button the host draws (header and toolbar items). */
export interface ButtonMeta extends DialogMeta {
  /** a Material Symbols icon name; required unless the item is a `component` */
  icon?: string
  /** shown on hover; the label when not set */
  tooltip?: string
  /** navigates there on click, e.g. `/dashboard/comments` (exactly one action: see the slot) */
  to?: string
}

/** Context of a button's code (`run`, `dialog`, `menu`, `component`) besides the slot's own. */
export interface ButtonScope {
  /** goes to an AYON URL, e.g. `navigate('/dashboard/comments')` */
  navigate: (to: string) => void
}

/** What a `dialog` piece gets besides the slot context. */
export interface DialogScope {
  /** Portal target when dialogFooter is enabled, null until mounted. */
  footerTarget?: HTMLElement | null
  /** closes the dialog */
  close: () => void
}

/** What a `popover` piece gets besides the slot context. */
export interface PopoverScope {
  /** closes the popover */
  close: () => void
}

/**
 * What a `component` gets besides the slot context when it draws the button of a `popover`. The
 * host anchors the popover on the component's box.
 */
export interface PopoverButtonScope {
  /** the popover is open: show the button as active (`aria-expanded`) */
  popoverOpen: boolean
  /** opens or closes the popover: the button's `onClick` */
  togglePopover: () => void
}

/** An entry of a button's `menu`. */
export type AddonMenuItem =
  | { divider: true }
  | {
      id: string
      label: string
      icon?: string
      /** goes to an AYON URL when clicked */
      to?: string
      /** opens an external URL in a new tab when clicked */
      href?: string
      /** called when clicked; an error is shown as a toast */
      onClick?: () => void | Promise<void>
      /** a submenu */
      items?: AddonMenuItem[]
      disabled?: boolean
      selected?: boolean
      danger?: boolean
    }

/** What a `menu` piece exports as default: the menu's items, built each time the menu opens. */
export type MenuPiece<S extends SlotName> = (
  context: SlotContext<S>,
) => AddonMenuItem[] | Promise<AddonMenuItem[]>

/**
 * The pieces of a button: what a click does. Set exactly one of them, or `to` in the description.
 */
export interface ButtonPieces<S extends SlotName> {
  /** called on click with the context (it has `navigate`) */
  run?: Loader<RunPiece<S>>
  /** the content of a dialog the host opens and closes: AYON's dialog with title and close button, unless `dialogHeader: false` */
  dialog?: Loader<ComponentType<SlotProps<S> & DialogScope>>
  /** the items of a menu the host opens under the button, like the header's help menu */
  menu?: Loader<MenuPiece<S>>
  /**
   * the content of a popover the host opens under the button, like the header's menus: the host
   * positions it and closes it on a click outside or Escape (an Escape or click inside a menu or
   * dialog opened from the popover closes only that). It gets `close`
   */
  popover?: Loader<ComponentType<SlotProps<S> & PopoverScope>>
  /**
   * the addon's own component instead of the host's button: a dropdown, a toggle, anything. With
   * `popover`, it is the popover's button (its icon, a badge, a tooltip of its own) and gets
   * `popoverOpen` and `togglePopover`
   */
  component?:
    | Loader<ComponentType<SlotProps<S>>>
    | Loader<ComponentType<SlotProps<S> & PopoverButtonScope>>
}

/** Description of a `header.item` contribution. */
export interface HeaderItemMeta extends ButtonMeta {
  /** unique among the addon's header items */
  id: string
  /** shown next to the icon on the left, as the tooltip on the right */
  label: string
  /** `left`: after the Home button; `right`: before chat and the inbox */
  placement: 'left' | 'right'
  /** order among addon items on the same side, lowest first */
  order?: number
}

/** Context of a header item. */
export interface HeaderItemContext extends ButtonScope {
  /** the project whose page is open, else `null` */
  projectName: string | null
}

/** Description of a panel tab: `detailsPanel.tab`, `listDetails.tab`, `addonSettings.tab`. */
export interface PanelTabMeta {
  /** the tab id is `<addon>.<id>` */
  id: string
  /** the title of the tab's header, and the tab button's tooltip unless `tooltip` is set */
  label: string
  /** the tab button's tooltip; the label when not set */
  tooltip?: string
  /** a Material Symbols icon name, the tab button */
  icon: string
}

/** Description of a `detailsPanel.tab` contribution. */
export interface DetailsPanelTabMeta extends PanelTabMeta {
  /** entity types the tab shows for; all when not set */
  entityTypes?: string[]
}

/** Context of a details panel tab. */
export interface DetailsPanelTabContext extends ProjectNameScope, EntityScope {
  /** where the panel is open (`overview`, `dashboard`, `inbox`, ...); the panel opens in many places */
  scope: string
}

/** What a menu item's `run` piece exports as default: called on click with the slot context. */
export type RunPiece<S extends SlotName> = (context: SlotContext<S>) => void | Promise<void>

/** Where an addon's item goes in a menu. */
export type MenuItemPosition = 'top' | 'bottom'

/** Description of a menu item contribution. */
export interface MenuItemMeta {
  /** unique among the addon's items of the slot */
  id: string
  /** the menu entry */
  label: string
  /** a Material Symbols icon name */
  icon: string
  /**
   * `top`: first in the menu; `bottom` (default): after the menu's own items, above the
   * destructive ones (Delete, Archive)
   */
  position?: MenuItemPosition
  /** order among addon items with the same position, lowest first */
  order?: number
}

/**
 * Description of an item in a panel header's "more" menu (the project list, the lists panel, the
 * slicer, Review's playlist), which can also be a button in that header.
 */
export interface HeaderMenuItemMeta extends MenuItemMeta {
  /**
   * also a button in the header while there is room for it, in menu order from the right (the last
   * pinned goes first when the header gets narrow); it stays in the "more" menu. An AYON without
   * pinned buttons shows it in the menu only
   */
  pinned?: boolean
}

/**
 * The pieces of a menu item that can open a dialog (`entityMenuItem`, `detailsPanel.menuItem`,
 * `slicer.menuItem`, `projectList.menuItem`, `lists.menuItem`): what a click does. Set exactly one.
 * An addon's own slot of menu items can take them too: `useSlotMenuItems` and
 * `activateContribution` open the `dialog`.
 */
export interface MenuItemPieces<S extends SlotName> {
  /** called with the context on click */
  run?: Loader<RunPiece<S>>
  /**
   * the content of a dialog the host opens on click: AYON's dialog with title and close button,
   * unless `dialogHeader: false`. Version 2 of the slot: the helper stamps `slotVersion: 2`, so an
   * older AYON skips the item
   */
  dialog?: Loader<ComponentType<SlotProps<S> & DialogScope>>
}

/** Description of a `detailsPanel.menuItem` contribution. */
export interface DetailsPanelMenuItemMeta extends MenuItemMeta, DialogMeta {
  /** entity types the item shows for; all when not set */
  entityTypes?: string[]
  /**
   * shown as an icon button in the panel's header, next to the "more" button, instead of in its
   * menu (the label is the tooltip); `position` and `order` then order the header buttons
   */
  pinned?: boolean
}

/** Context of a details panel menu item. */
export interface DetailsPanelMenuItemContext extends ProjectNameScope, EntityScope {}

/** Description of an `activityFeed.headerItem` contribution. */
export interface ActivityFeedHeaderItemMeta extends ButtonMeta {
  /** unique among the addon's activity header items */
  id: string
  /** the menu entry, or the button's tooltip */
  label: string
  /** entity types it shows for; all when not set */
  entityTypes?: string[]
  /**
   * shown as an icon button in the header, next to the "more" button, instead of in its menu;
   * `position` and `order` then order the header buttons
   */
  pinned?: boolean
  /** `top`: first in the menu; `bottom` (default): after the menu's own items */
  position?: MenuItemPosition
  /** order among addon items with the same position, lowest first */
  order?: number
}

/** Context of an activity feed header item. */
export interface ActivityFeedHeaderItemContext extends ProjectNameScope, EntityScope, ButtonScope {
  /** the feed's filter, as its search and filter bar sets it */
  filter: QueryFilter
  /** the list or review session the entities are shown in, when one is open */
  entityListId?: string
}

/** Description of a `listDetails.tab` contribution. */
export interface ListDetailsTabMeta extends PanelTabMeta {
  /**
   * the list types it shows on (`generic`, `review-session`); every list when not set. Needs
   * version 2 of the slot: `listDetailsTab` stamps `slotVersion: 2` when it is set, so an older
   * AYON skips the tab instead of showing it on every list
   */
  entityListTypes?: string[]
}

/** Context of a list details tab. */
export interface ListDetailsTabContext extends ProjectNameScope {
  /** the list the panel shows */
  list: EntityListRef
  /**
   * where the panel is: `lists` (the Lists page), `reviews` (the Reviews page) or `review` (a
   * review session in Review)
   */
  scope: string
}

/** Description of a `tableColumn` contribution. */
export interface TableColumnMeta {
  /** part of the column id, so only letters, digits and `_` */
  id: string
  /** the column header and its name in the column settings */
  label: string
  icon?: string
  /** entity types with a cell; other rows show an empty read-only cell. All when not set */
  entityTypes?: string[]
  /** which tables offer it; all (Overview, Products, Lists) when not set */
  pages?: ProjectTablePage[]
  /** width in pixels. Addon columns start hidden: users show them in Customize */
  width?: number
  /**
   * where the column sits in the "Add column" menu: a submenu named after the addon when not
   * set, a submenu with this name (columns giving the same name share it, across addons too), or
   * `false` for the menu's top level
   */
  menu?: string | false
  /**
   * cache tags of AYON's api that the values depend on: when one is invalidated (by your
   * mutations or AYON's), the values are fetched again as with `refreshTableColumn`. Needs
   * `fetchValues`. Names as you register them (`enhanceEndpoints({ addTagTypes })`, prefixed with
   * your addon name) or AYON's own. A plain name follows invalidations of the whole type only: to
   * follow `{ type, id }`, such as a list tag, give that tag
   */
  providesTags?: TableColumnTag[]
}

/**
 * A cache tag a `tableColumn` depends on (`providesTags`), as in RTK Query: a tag type, or a type
 * and id. Invalidating `'x'` refreshes columns that list `'x'` or `{ type: 'x', id }`;
 * invalidating `{ type: 'x', id: 'LIST' }` refreshes only columns that list that tag.
 */
export type TableColumnTag = string | { type: string; id?: string | number }

/** Context of one cell of a `tableColumn`. */
export interface TableCellContext extends ProjectNameScope {
  page: ProjectTablePage
  entity: EntityRef
  /**
   * what the column's `fetchValues` returned for this entity (for a `cellValue(value, { copy })`,
   * its `value`); `undefined` without `fetchValues`
   */
  value: unknown
}

/** What a column's `fetchValues` gets. */
export interface TableColumnFetchArgs extends ProjectNameScope {
  page: ProjectTablePage
  /** the rows to get values for (entities, not list items): at most 100 */
  entities: EntityRef[]
  /** aborted when the table no longer needs them (another project or table) */
  signal: AbortSignal
}

/**
 * Gets a column's values, by entity id; each cell gets its own as `value`. A value is any plain
 * data (no class instances or functions): the value itself, or `cellValue(value, { copy })` to
 * give Copy its own text, such as `cellValue({ total: 12500, currency: 'EUR' }, { copy: '12500 EUR' })`.
 * Copy takes `copy`, else the value as text (strings, numbers, booleans, lists joined with `, `;
 * nothing for other objects). A plain `{ value, copy }` object is a value like any other. AYON calls it with
 * the rows that come on screen and that it has no value for yet, in batches once scrolling
 * pauses, and keeps what it returns: scrolling back costs nothing. A row whose entity changes
 * (here or by someone else) is asked for again; for anything else the values depend on, list its
 * cache tags in the column's `providesTags`, or call `refreshTableColumn(id)` to ask again for all.
 * When it throws, those cells show the error and are tried again when they next come on
 * screen. Fetch through AYON's store (`dispatch(api.endpoints.x.initiate(...))`) to share its
 * cache.
 */
export type TableColumnFetch = (args: TableColumnFetchArgs) => Promise<Record<string, unknown>>

/** Description of an `entityMenuItem` contribution. */
export interface EntityMenuItemMeta extends MenuItemMeta, DialogMeta {
  /** entity types it acts on: shown only when every selected entity is one of them. All when not set */
  entityTypes?: string[]
  /** which tables offer it; all (Overview, Products, Lists) when not set */
  pages?: ProjectTablePage[]
  /** `single`: only for one selected entity; `multi` (default): for one or more */
  selection?: 'single' | 'multi'
}

/** Context of an entity menu item. */
export interface EntityMenuItemContext extends ProjectNameScope, ProjectTableScope {
  page: ProjectTablePage
  /** the selected entities (not table rows: list items resolve to their entity) */
  entities: EntityRef[]
}

/**
 * A table with addon shortcuts: the project tables (`overview`, `products`, `lists`) and the
 * panels' tables: the slicer, the project list, the Lists page's lists and the Products page's
 * versions.
 */
export type ShortcutTable =
  | ProjectTablePage
  | 'slicer'
  | 'projects'
  | 'listsPanel'
  | 'versionsPanel'

/** Description of a `table.shortcut` contribution. */
export interface TableShortcutMeta extends DialogMeta {
  /** unique among the addon's shortcuts */
  id: string
  /** what it does, e.g. `Copy row as JSON`; the dialog's title when `dialogTitle` is not set */
  label: string
  /**
   * the key and its modifiers joined by `+`, lower case: `g`, `shift+mod+c`, `alt+1`, `f2`. `mod` is
   * ⌘ on macOS and Ctrl elsewhere; `ctrl`, `meta`, `alt` and `shift` are the keys themselves.
   * Letters and digits match the key's place on the keyboard, so `alt+g` works on macOS too
   */
  keys: string
  /**
   * which tables it works in; all when not set. `overview`, `products`, `lists` (the project
   * tables), `slicer`, `projects`, `listsPanel`, `versionsPanel`
   */
  tables?: ShortcutTable[]
}

/** A table row a shortcut acts on. */
export interface TableRowRef {
  /** project tables: the entity's id (list items resolve to their entity); else the row's id */
  id: string
  /** project tables: `folder`, `task`, `product`, `version`, ... */
  entityType?: string
  name?: string
  label?: string
  /**
   * the row as the table has it: an entity's fields and `attrib` in the project tables, the
   * project, list, version or slicer value in the panels
   */
  data: Record<string, unknown>
}

/** Context of a table shortcut. */
export interface TableShortcutContext extends ProjectTableScope {
  /** the table the key was pressed in */
  table: ShortcutTable
  /** the open project; `null` in the project list */
  projectName: string | null
  /** the rows it acts on: the selected ones when the key was pressed in one of them, else its row */
  rows: TableRowRef[]
  /**
   * the entities of `rows` in the project tables (list items resolve to their entity); empty in
   * the panels' tables, whose rows are not all entities: read `rows` there
   */
  entities: EntityRef[]
  /** where the key was pressed: the row's id, and the column's in the project tables */
  focused: { rowId: string; columnId?: string }
  /** project tables: the selected cells, by row (entity) and column id; empty elsewhere */
  cells: { rowId: string; columnId: string }[]
}

/** The pieces of a table shortcut: what the key does. Set exactly one. */
export interface TableShortcutPieces {
  /** called with the context when the key is pressed */
  run?: Loader<RunPiece<'table.shortcut'>>
  /** the content of a dialog the host opens: AYON's dialog with title and close button, unless `dialogHeader: false` */
  dialog?: Loader<ComponentType<SlotProps<'table.shortcut'> & DialogScope>>
}

/** Which menu a list's menu item is in: the right-click menu or the "more" dropdown. */
export type MenuKind = 'context' | 'dropdown'

/**
 * Description of a `projectList.menuItem`, `slicer.menuItem` or `userDetails.menuItem`
 * contribution.
 */
export interface ListMenuItemMeta extends MenuItemMeta {
  /** which menus show it: both when not set */
  in?: MenuKind[]
}

/** Description of a `projectList.menuItem` contribution: `pinned` applies to the "more" dropdown. */
export interface ProjectListMenuItemMeta extends ListMenuItemMeta, HeaderMenuItemMeta, DialogMeta {}

/** Context of a project list menu item. */
export interface ProjectListMenuItemContext {
  /** the selected projects (project folders left out) */
  projectNames: string[]
  menu: MenuKind
}

/** Description of a `lists.menuItem` contribution: `pinned` applies to the "more" dropdown. */
export interface ListsMenuItemMeta extends ListMenuItemMeta, HeaderMenuItemMeta, DialogMeta {
  /** the list types it shows for (`generic`, `review-session`); every list type when not set */
  entityListTypes?: string[]
}

/** Context of a lists panel menu item. */
export interface ListsMenuItemContext extends ProjectNameScope {
  /** the selected lists (list folders left out) */
  listIds: string[]
  /** the list type the panel shows: `generic` on the Lists page, `review-session` on the Reviews page */
  entityListType: string
  menu: MenuKind
}

/** Description of a `slicer.menuItem` contribution: `pinned` applies to the panel's "more" dropdown. */
export interface SlicerMenuItemMeta extends ListMenuItemMeta, HeaderMenuItemMeta, DialogMeta {
  /** slice types it shows for (`hierarchy`, `assignees`, `status`, ...); all when not set */
  sliceTypes?: string[]
}

/** A row of the slicer: a folder in `hierarchy`, a value (user, status, type) in the others. */
export interface SlicerRowRef {
  id: string
  label?: string
  /** for `hierarchy` rows: `folder` (or `task`) */
  entityType?: string
}

/** Context of a slicer menu item. */
export interface SlicerMenuItemContext extends ProjectNameScope {
  sliceType: string
  /** the rows it acts on: the selected ones, or the right-clicked one */
  selected: SlicerRowRef[]
  /** `hierarchy`: the folders and tasks of `selected`; empty for the other slice types */
  entities: EntityRef[]
  menu: MenuKind
}

/** Description of a `projectTable.toolbarItem` contribution. */
export interface ProjectTableToolbarItemMeta extends ButtonMeta {
  /** unique among the addon's toolbar items */
  id: string
  /** shown next to the icon; an icon-only button when not set */
  label?: string
  /** which tables' toolbars show it; all (Overview, Products, Lists) when not set */
  pages?: ProjectTablePage[]
}

/** Context of a project table toolbar item. */
export interface ProjectTableToolbarItemContext
  extends ProjectNameScope,
    ButtonScope,
    ProjectTableScope {
  page: ProjectTablePage
  /** on Lists: the open list */
  list?: { id: string; label: string; entityType: string }
}

/** Description of a `projectTable.columnMenuItem` contribution. */
export interface ProjectTableColumnMenuItemMeta extends Omit<MenuItemMeta, 'position'>, DialogMeta {
  /** the menu entry; `{column}` becomes the column's name, e.g. `Chart tasks by {column}` */
  label: string
  /** which tables' columns offer it; all (Overview, Products, Lists) when not set */
  pages?: ProjectTablePage[]
  /**
   * column ids it shows for, e.g. `status`, `subType`, `assignees`; a trailing `*` matches a
   * prefix (`attrib_*`). All columns when not set
   */
  columns?: string[]
  /** only for columns the table can group by (`groupField` is set) */
  groupable?: boolean
  /** the `dialog`'s title, `{column}` as in `label`; the label when not set */
  dialogTitle?: string
}

/** Context of a project table column menu item. */
export interface ProjectTableColumnMenuItemContext extends ProjectNameScope, ProjectTableScope {
  page: ProjectTablePage
  /** the column's id: `status`, `subType`, `assignees`, `attrib_priority`, ... */
  columnId: string
  /** the column's name as its header shows it */
  columnLabel: string
  /**
   * the field the table groups by for this column, as `TableGroupBy.id` (`status`, `taskType`,
   * `attrib.priority`); `undefined` when the table cannot group by it
   */
  groupField?: string
}

/** The pieces of a column menu item: what pressing it does. Set exactly one. */
export interface ProjectTableColumnMenuItemPieces {
  /** called with the context on click */
  run?: Loader<RunPiece<'projectTable.columnMenuItem'>>
  /** the content of a dialog the host opens: AYON's dialog with title and close button, unless `dialogHeader: false` */
  dialog?: Loader<ComponentType<SlotProps<'projectTable.columnMenuItem'> & DialogScope>>
}

/** Which selections a user details contribution shows for. */
export type UserSelection = 'single' | 'multi'

/** Description of a `userDetails.section` contribution. */
export interface UserDetailsSectionMeta {
  /** unique among the addon's sections */
  id: string
  /** the section's title, above its content */
  title: string
  /** order among addon sections, lowest first */
  order?: number
  /** `single`: only when one user is selected; `multi` (default): for one or more */
  selection?: UserSelection
  /** also shown for service users, whose panel has no forms; `false` by default */
  serviceUsers?: boolean
}

/** Description of a `userDetails.menuItem` contribution. */
export interface UserDetailsMenuItemMeta extends ListMenuItemMeta {
  /** `single`: only when one user is selected; `multi` (default): for one or more */
  selection?: UserSelection
}

/** Context of a user details section or menu item. */
export interface UserDetailsContext extends UsersScope {
  /**
   * the signed-in user can't change these users (a manager and an admin among them): show,
   * don't edit
   */
  readOnly: boolean
}

/**
 * Context of a user details menu item: in the panel's "more" dropdown or the table's right-click
 * menu.
 */
export interface UserDetailsMenuItemContext extends UserDetailsContext {
  /** the menu it was clicked in */
  menu: MenuKind
}

/** Description of a `profile.section` contribution. */
export interface ProfileSectionMeta {
  /** unique among the addon's sections */
  id: string
  /** the section's title, above its content */
  title: string
  /** order among addon sections, lowest first */
  order?: number
  /**
   * a Power Pack feature: shown only with a Power Pack licence. Without one, AYON shows its own
   * preview of the feature where it has one. `false` by default
   */
  powerFeature?: boolean
}

/** Context of a profile section: nothing besides `user`, the signed-in user it is about. */
export type ProfileSectionContext = Record<never, never>

/** Description of a `projectSearch.pick` contribution. */
export interface ProjectSearchPickMeta {
  /** unique among the addon's contributions to the slot */
  id: string
  /** a Power Pack feature: used only with a Power Pack licence. `false` by default */
  powerFeature?: boolean
}

/** The entity types a pick search finds. */
export type ProjectSearchPickEntityType = 'folder' | 'task' | 'product' | 'version'

/** A search result as the picker keeps it: the entity, with its folder (and product for versions). */
export interface ProjectSearchPickResult {
  entityType: ProjectSearchPickEntityType
  entityId: string
  /** the entity's folder, the folder itself for a folder; `path` without the project, `/`-separated */
  folder: { id: string; name: string; label?: string | null; folderType?: string; path: string }
  task?: { id: string; name: string; label?: string | null; taskType?: string | null } | null
  product?: { id: string; name: string; productType?: string | null } | null
  /** `version` is negative for the hero version */
  version?: { id: string; version: number; hasReviewables?: boolean } | null
}

/** Context of a `projectSearch.pick` component. */
export interface ProjectSearchPickContext extends ProjectNameScope {
  /** the types to search, never empty; the picker passes one */
  entityTypes: ProjectSearchPickEntityType[]
  /** the text in the field: AYON's state, set it with `onQueryChange` */
  query: string
  /**
   * the field's text changed. Focus the field when it mounts. Escape with text clears it (`''`)
   * and stops there; Escape in an empty field reaches the picker, which closes
   */
  onQueryChange: (query: string) => void
  /** leave out versions without reviewables (the picker's "Show reviewables only" switch) */
  reviewablesOnly: boolean
  /** more than one result can be selected; otherwise selecting one replaces the selection */
  multiSelect: boolean
  /** ids of the selected entities, also ones selected outside the search */
  selectedIds: string[]
  /** why a result can't be selected, `undefined` when it can: show it dimmed, with the reason */
  getDisabledReason: (result: ProjectSearchPickResult) => string | undefined
  /** a click on a result: selects it, or deselects a selected one */
  onToggle: (result: ProjectSearchPickResult) => void
  /** Enter or double-click on a result: selects it and confirms the picker */
  onSubmit: (result: ProjectSearchPickResult) => void
}

/** Description of an `addonSettings.section` contribution. */
export interface AddonSettingsSectionMeta {
  /** unique among the addon's sections */
  id: string
  /** a Power Pack feature: shown only with a Power Pack licence. `false` by default */
  powerFeature?: boolean
}

/** Description of an `addonSettings.tab` contribution. */
export interface AddonSettingsTabMeta extends PanelTabMeta {
  /** a Power Pack feature: shown only with a Power Pack licence. `false` by default */
  powerFeature?: boolean
}

/** An addon in the settings editor. */
export interface AddonSettingsAddon {
  name: string
  version: string
  /** `production`, `staging` or the name of a dev bundle */
  variant: string
  title: string
}

/** The unsaved changes of an addon in the settings editor, as the editor keeps them. */
export interface AddonSettingsChanges {
  /** the settings with the unsaved changes, undefined until the editor loaded them */
  data: Record<string, unknown> | undefined
  /** paths of the changed settings */
  changed: string[][]
  /** paths of the overrides to remove */
  unpinned: string[][]
}

/** An item of the right-click menu of a setting. */
export interface AddonSettingsMenuItem {
  label?: string
  icon?: string
  command?: () => void
  disabled?: boolean
  separator?: boolean
}

/** Items to add at the top of the right-click menu of a setting, for its addon and path. */
export type AddonSettingsMenu = (addonName: string, path: string[]) => AddonSettingsMenuItem[]

/** Context of the settings editor's slots (`addonSettings.section`, `addonSettings.tab`). */
export interface AddonSettingsContext {
  /** the addons the editor shows, top to bottom; empty when none is selected */
  addons: AddonSettingsAddon[]
  /** the project whose settings the editor shows; `null` for the studio settings */
  projectName: string | null
  /** the settings schemas of the addons, by addon name, once the editor has loaded them */
  schemas: Record<string, Record<string, unknown>>
  /** the setting selected in the editor; a new object on every click, also of the same setting */
  selected: { addonName: string; path: string[] } | null
  /** the editor has unsaved changes (AYON's "Changes" tab) */
  hasChanges: boolean
  /**
   * the editor is still loading the settings of an addon it shows: requests of your own wait until
   * it is done, so the settings don't wait on them
   */
  isLoading: boolean
  /** the paths of the unsaved changes of the addons shown, by addon name */
  changedPaths: Record<string, string[][]>
  /** selects a setting in the editor and scrolls to it */
  focusSetting: (addonName: string, path: string[]) => void
  /** the unsaved changes of an addon, read when called */
  getChanges: (addonName: string) => AddonSettingsChanges
  /** replaces the unsaved changes of an addon; the editor's Save button saves them */
  setChanges: (addonName: string, changes: AddonSettingsChanges) => void
  /** drops the unsaved change of a setting, and of the settings below it */
  revertChange: (addonName: string, path: string[]) => void
  /**
   * a CSS selector of an addon's settings form, to style its settings: each setting is an element
   * with `data-fieldid` `root_<path joined by _>`
   */
  formSelector: (addonName: string) => string
  /** adds items to the top of the right-click menu of a setting; returns the function removing them */
  addSettingMenu: (menu: AddonSettingsMenu) => () => void
}

/** Description of a `bundles.section` contribution. */
export interface BundlesSectionMeta {
  /** unique among the addon's contributions to the slot */
  id: string
  /** a Power Pack feature: shown only with a Power Pack licence. `false` by default */
  powerFeature?: boolean
}

/** A bundle in the list of the Bundles page. */
export interface BundlesPageBundle {
  name: string
  isProduction: boolean
  isStaging: boolean
  isDev: boolean
}

/** Context of a `bundles.section`: the Bundles page it is shown on. */
export interface BundlesContext {
  /** the bundles the list shows, with its filters (archived, project, dev bundles) */
  bundles: BundlesPageBundle[]
  /** names of the bundles selected in the list */
  selected: string[]
  /** selects a bundle in the list and shows it */
  selectBundle: (name: string) => void
}

/** Description of an `app.service` contribution. */
export interface AppServiceMeta {
  /** unique among the addon's services */
  id: string
}

/** Context of a service. */
export interface AppServiceContext {
  /** the project whose page is open, else `null` */
  projectName: string | null
}

/** Description of a `projectTable.customizeSection` contribution. */
export interface ProjectTableCustomizeSectionMeta {
  /** unique among the addon's sections */
  id: string
  /** the section's entry in Customize and its title when open */
  title: string
  /** a Material Symbols icon name */
  icon: string
  /** which tables' Customize panels show it; all (Overview, Products, Lists) when not set */
  pages?: ProjectTablePage[]
}

/** Context of a Customize section. */
export interface ProjectTableCustomizeSectionContext extends ProjectNameScope {
  page: ProjectTablePage
}

/** Context of a studio page. */
export interface StudioPageContext extends ViewsScope {
  /** projects selected in the page's `<ProjectList>`; saved per page */
  selectedProjects: string[]
}

/** Context of a studio route. */
export interface StudioRouteContext {
  /** projects selected in the route's `<ProjectList>`; saved per route */
  selectedProjects: string[]
}

/** The name of a slot, e.g. `'project.page'`. */
export type SlotName = keyof SlotMap & string

/**
 * What the code of a contribution to slot `S` gets: `{ slot: S, user, ...context }`. The host
 * passes the slot's own context; `ContributionView` and `runContribution` add `slot` and `user`.
 */
export type SlotContext<S extends SlotName> = S extends SlotName
  ? { slot: S } & UserScope & SlotMap[S]['context']
  : never

/** Props of the component a contribution to slot `S` renders. Same as `SlotContext<S>`. */
export type SlotProps<S extends SlotName> = SlotContext<S>

/** What the host checks for each slot when it reads a manifest. */
export interface SlotDefinition {
  version: number
  /** description fields that must be non-empty strings */
  required: readonly string[]
  /** pieces that must be loaders */
  pieces: readonly string[]
  /** pieces that may be left out */
  optionalPieces?: readonly string[]
  /** description fields that may be left out, and the pattern they must match when set */
  optional?: { readonly [field: string]: RegExp }
  /** further rules: returns why the contribution is skipped, or nothing */
  check?: (contribution: Readonly<Record<string, unknown>>) => string | undefined
}

/**
 * A slot an addon declares for other addons to contribute to: what the host checks, under a name
 * that starts with the addon's own (`<addon>.<name>`). Its types reach contributors through the
 * addon's contract package, which augments `SlotMap`; this is the run-time half.
 */
export interface SlotDeclaration extends SlotDefinition {
  /** `<addon>.<name>`, the name without dots, e.g. `example.cardMenuItem` */
  name: string
  /**
   * a short title for people, e.g. `Card menu item`: what the dev shell lists the slot as. Without
   * one, the name after the dot in words (`cardMenuItem`: "Card menu item")
   */
  label?: string
  /** where it shows, one line for `ayon-addon slots` */
  description?: string
  /**
   * a contribution of the slot's shape that AYON shows with Show slots on (developer mode), after
   * the slot's real contributions: its description fields and, optionally, its pieces. A required
   * field or piece left out is filled in: the label, and a piece that shows it in one line, with
   * the slot and its context in its tooltip (`ExampleInline`), or, for `run`, says it was used.
   * Its `run` is always AYON's, which only says it was used: using an example changes nothing. Its
   * components are your code: keep them to display only
   */
  example?: SlotExample
}

/**
 * A slot's example contribution: the fields of a contribution to the slot, without `id` (AYON
 * gives it one). Pieces are optional loaders, like a contribution's.
 */
export type SlotExample = { readonly [field: string]: unknown }

// the server's NAME_REGEX: what the views API takes as a view type
const VIEW_TYPE_PATTERN = /^[a-zA-Z0-9_]([a-zA-Z0-9_.-]*[a-zA-Z0-9_])?$/
const pageFields = { access: /^(manager|admin)$/, viewType: VIEW_TYPE_PATTERN }
const menuItemFields = { position: /^(top|bottom)$/ }
const selectionField = /^(single|multi)$/

// header and toolbar items: exactly one action (a `component` may be a popover's button), and an
// icon unless the addon draws the item
const BUTTON_ACTIONS = ['to', 'run', 'dialog', 'menu', 'popover', 'component'] as const
const buttonPieces = ['run', 'dialog', 'menu', 'popover', 'component']
const buttonFields = { to: /^\//, dialogSize: /^(sm|md|lg|full)$/ }
const checkDialogOptions = (item: Readonly<Record<string, unknown>>) => {
  for (const key of ['dialogHeader', 'dialogFooter']) {
    if (item[key] !== undefined && typeof item[key] !== 'boolean')
      return `${key} must be true or false`
  }
}
const checkButton = (item: Readonly<Record<string, unknown>>) => {
  const actions = BUTTON_ACTIONS.filter((action) => item[action] !== undefined)
  const clicks =
    item.popover !== undefined ? actions.filter((action) => action !== 'component') : actions
  if (clicks.length !== 1) {
    return `set exactly one of ${BUTTON_ACTIONS.join(', ')} (it has ${
      actions.join(', ') || 'none'
    })`
  }
  if (item.component === undefined && typeof item.icon !== 'string') return 'missing icon'
  return checkDialogOptions(item)
}

// menu items, column menu items and table shortcuts: `run` or `dialog`
const checkRunOrDialog = (item: Readonly<Record<string, unknown>>) => {
  const actions = ['run', 'dialog'].filter((action) => item[action] !== undefined)
  if (actions.length !== 1)
    return `set exactly one of run, dialog (it has ${actions.join(', ') || 'none'})`
  return checkDialogOptions(item)
}
const menuItemDialogFields = { ...menuItemFields, dialogSize: buttonFields.dialogSize }

// table shortcuts: exactly one action, and keys that parse and aren't AYON's own
const checkShortcut = (item: Readonly<Record<string, unknown>>) => {
  const action = checkRunOrDialog(item)
  if (action) return action
  const shortcut = parseShortcut(String(item.keys))
  if (!shortcut) return `keys "${item.keys}" is not a key combination, e.g. "g" or "shift+mod+c"`
  if (isReservedShortcut(shortcut)) return `keys "${item.keys}" is one of AYON's own table keys`
}

// column menu items: exactly one action, column ids as a list of names
const checkColumnMenuItem = (item: Readonly<Record<string, unknown>>) => {
  const action = checkRunOrDialog(item)
  if (action) return action
  const { columns, groupable } = item
  if (
    columns !== undefined &&
    !(Array.isArray(columns) && columns.every((id) => typeof id === 'string' && id))
  ) {
    return "columns must be a list of column ids, e.g. ['status', 'attrib_*']"
  }
  if (groupable !== undefined && typeof groupable !== 'boolean')
    return 'groupable must be true or false'
}

// table columns: a menu name or false, and tags (RTK Query's shape) only with values to refresh
const isTag = (tag: unknown) => {
  if (typeof tag === 'string') return !!tag
  const { type, id } = (tag ?? {}) as { type?: unknown; id?: unknown }
  return typeof type === 'string' && !!type && ['undefined', 'string', 'number'].includes(typeof id)
}
const checkTableColumn = (item: Readonly<Record<string, unknown>>) => {
  if (
    item.menu !== undefined &&
    item.menu !== false &&
    !(typeof item.menu === 'string' && item.menu.trim())
  ) {
    return 'menu must be a name or false'
  }
  if (item.providesTags === undefined) return
  if (!Array.isArray(item.providesTags) || !item.providesTags.every(isTag)) {
    return "providesTags must be a list of tag types or { type, id } tags, e.g. ['myaddonItem']"
  }
  if (!item.fetchValues) return 'providesTags needs fetchValues: the tags refresh its values'
}

// a header menu item's button
const checkPinned = (item: Readonly<Record<string, unknown>>) =>
  item.pinned !== undefined && typeof item.pinned !== 'boolean'
    ? 'pinned must be true or false'
    : undefined

// the list types a list contribution shows for
const checkListTypes = (item: Readonly<Record<string, unknown>>) =>
  item.entityListTypes !== undefined &&
  !(
    Array.isArray(item.entityListTypes) &&
    item.entityListTypes.every((type) => typeof type === 'string')
  )
    ? 'entityListTypes must be a list of list types'
    : undefined

// a route's path below its base, in React Router's syntax: a name first, then names and :params,
// optionally a trailing *
const ROUTE_PATH = /^[A-Za-z0-9_-]+(\/(:[A-Za-z_]\w*|[A-Za-z0-9_-]+))*(\/\*)?$/
const checkRoutePath = (item: Readonly<Record<string, unknown>>) =>
  ROUTE_PATH.test(String(item.path))
    ? undefined
    : `path "${item.path}" must be names and :params joined by /, starting with a name, e.g. "storyboards/:sessionId"`

/** The slots this host knows. A contribution to any other slot is skipped. */
export const SLOTS: { readonly [S in SlotName]: SlotDefinition } = {
  'project.page': {
    version: 1,
    required: ['title'],
    pieces: ['component'],
    optional: pageFields,
    check: (item) =>
      item.detailsPanel !== undefined && typeof item.detailsPanel !== 'boolean'
        ? 'detailsPanel must be true or false'
        : undefined,
  },
  'studio.page': { version: 1, required: ['title'], pieces: ['component'], optional: pageFields },
  'project.route': {
    version: 1,
    required: ['path'],
    pieces: ['component'],
    check: (item) =>
      checkRoutePath(item) ??
      (/(^|\/):projectName(\/|$)/.test(String(item.path))
        ? 'path can\'t have a ":projectName" param: AYON\'s route has it already'
        : undefined),
  },
  'studio.route': { version: 1, required: ['path'], pieces: ['component'], check: checkRoutePath },
  'header.item': {
    version: 1,
    required: ['label'],
    pieces: [],
    optionalPieces: buttonPieces,
    optional: buttonFields,
    check: checkButton,
  },
  'detailsPanel.tab': { version: 1, required: ['label', 'icon'], pieces: ['component'] },
  'listDetails.tab': {
    version: 2,
    required: ['label', 'icon'],
    pieces: ['component'],
    check: checkListTypes,
  },
  'detailsPanel.menuItem': {
    version: 2,
    required: ['label', 'icon'],
    pieces: [],
    optionalPieces: ['run', 'dialog'],
    optional: menuItemDialogFields,
    check: (item) =>
      item.pinned !== undefined && typeof item.pinned !== 'boolean'
        ? 'pinned must be true or false'
        : checkRunOrDialog(item),
  },
  'activityFeed.headerItem': {
    version: 1,
    required: ['label'],
    pieces: [],
    optionalPieces: buttonPieces,
    optional: { ...buttonFields, ...menuItemFields },
    check: (item) => checkPinned(item) ?? checkButton(item),
  },
  tableColumn: {
    version: 1,
    required: ['label'],
    pieces: ['cell'],
    optionalPieces: ['fetchValues'],
    check: checkTableColumn,
  },
  entityMenuItem: {
    version: 2,
    required: ['label', 'icon'],
    pieces: [],
    optionalPieces: ['run', 'dialog'],
    optional: menuItemDialogFields,
    check: checkRunOrDialog,
  },
  'projectList.menuItem': {
    version: 2,
    required: ['label', 'icon'],
    pieces: [],
    optionalPieces: ['run', 'dialog'],
    optional: menuItemDialogFields,
    check: (item) => checkPinned(item) ?? checkRunOrDialog(item),
  },
  'lists.menuItem': {
    version: 2,
    required: ['label', 'icon'],
    pieces: [],
    optionalPieces: ['run', 'dialog'],
    optional: menuItemDialogFields,
    check: (item) => checkPinned(item) ?? checkListTypes(item) ?? checkRunOrDialog(item),
  },
  'slicer.menuItem': {
    version: 2,
    required: ['label', 'icon'],
    pieces: [],
    optionalPieces: ['run', 'dialog'],
    optional: menuItemDialogFields,
    check: (item) => checkPinned(item) ?? checkRunOrDialog(item),
  },
  'projectTable.toolbarItem': {
    version: 1,
    required: [],
    pieces: [],
    optionalPieces: buttonPieces,
    optional: buttonFields,
    check: checkButton,
  },
  'projectTable.columnMenuItem': {
    version: 1,
    required: ['label', 'icon'],
    pieces: [],
    optionalPieces: ['run', 'dialog'],
    optional: { dialogSize: buttonFields.dialogSize },
    check: checkColumnMenuItem,
  },
  'projectTable.customizeSection': {
    version: 1,
    required: ['title', 'icon'],
    pieces: ['component'],
  },
  'table.shortcut': {
    version: 1,
    required: ['label', 'keys'],
    pieces: [],
    optionalPieces: ['run', 'dialog'],
    optional: { dialogSize: buttonFields.dialogSize },
    check: checkShortcut,
  },
  'app.service': { version: 1, required: [], pieces: ['component'] },
  'userDetails.section': {
    version: 1,
    required: ['title'],
    pieces: ['component'],
    optional: { selection: selectionField },
    check: (item) =>
      item.serviceUsers !== undefined && typeof item.serviceUsers !== 'boolean'
        ? 'serviceUsers must be true or false'
        : undefined,
  },
  'userDetails.menuItem': {
    version: 1,
    required: ['label', 'icon'],
    pieces: ['run'],
    optional: { ...menuItemFields, selection: selectionField },
  },
  'profile.section': {
    version: 1,
    required: ['title'],
    pieces: ['component'],
    check: (item) =>
      item.powerFeature !== undefined && typeof item.powerFeature !== 'boolean'
        ? 'powerFeature must be true or false'
        : undefined,
  },
  'addonSettings.section': {
    version: 1,
    required: [],
    pieces: ['component'],
    check: (item) =>
      item.powerFeature !== undefined && typeof item.powerFeature !== 'boolean'
        ? 'powerFeature must be true or false'
        : undefined,
  },
  'addonSettings.tab': {
    version: 1,
    required: ['label', 'icon'],
    pieces: ['component'],
    check: (item) =>
      item.powerFeature !== undefined && typeof item.powerFeature !== 'boolean'
        ? 'powerFeature must be true or false'
        : undefined,
  },
  'bundles.section': {
    version: 1,
    required: [],
    pieces: ['component'],
    check: (item) =>
      item.powerFeature !== undefined && typeof item.powerFeature !== 'boolean'
        ? 'powerFeature must be true or false'
        : undefined,
  },
  'projectSearch.pick': {
    version: 1,
    required: [],
    pieces: ['component'],
    check: (item) =>
      item.powerFeature !== undefined && typeof item.powerFeature !== 'boolean'
        ? 'powerFeature must be true or false'
        : undefined,
  },
}

export const isKnownSlot = (slot: unknown): slot is SlotName =>
  typeof slot === 'string' && Object.prototype.hasOwnProperty.call(SLOTS, slot)
