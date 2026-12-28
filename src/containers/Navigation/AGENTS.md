# Navigation: sidebar, tab rows and where addon pages go

Spec: AYON-20261125-001 (variant B). A context is a project (`/projects/<name>/…`) or Home (every
other page). Its sidebar lists places; the selected place owns the tab row.

The context reads as a path (Milan, 2026-11-27): Home, then in the top bar the project and the
entity. Home is the sidebar's first button, above a divider and the context's places, outside
`ProjectRail` / `StudioRail` so it stays put when the context changes; at Home it isn't filled (a
place below it is selected), only its icon. The sidebar is a sheet from the window's top, beside
the top bar and the page; Home's top is level with the path's, and the path starts in line with
the page's edge. Without a sidebar (guests, an addon's own route) Home leads the path in the top
bar instead (`.header-home`, hidden beside the sidebar in `index.scss`). The context pill leads
with the project's thumbnail (the pill's height but a 2px rim; without one, a placeholder with the
project icon, as on the Projects page) and isn't tinted. Clicking the path turns it into the
URI field (useful for settings URIs); where there's no path, the room after the pill does, named
"Go to URI…" while you point at it. The copy button shows only while you point at the pill (or
tab to it); it keeps its room when hidden, so showing it never folds the path again. "Choose a
project" on Home is a plain button (review, 2026-12-03).

## How it fits together

- **One registry.** `useProjectNavigation`, `useStudioNavigation` and `useSettingsNavigation` build
  `NavItem`s from the sources the pages render from (core modules, the addon pages AYON reserves,
  legacy keyword remotes, `project.page` / `studio.page` contributions, classic iframe addons,
  settings sub-pages). The pages call the same hooks, so a tab and its page always agree.
- **The sidebar** (`NavRail`) is mounted once in `app.tsx`, in `.app-body` beside `.app-main`
  (the top bar over `.app-page`, which holds `AppRoutes`). Pages still render their own `AppNavLinks`: the project page and Home
  with only the active item's tabs (`findActiveItem` by path), Studio settings with the Settings
  item's tabs, and the Project manager, Inbox and Account with rows they build themselves. The views
  button portals into the tab and the tab row's access redirect keys on `useParams().module`, so the
  row can't move into a shared shell. A page that is still loading (its code, an addon's modules,
  the project) shows `PageSkeleton` in the page's area, never `LoadingPage` over the frame (review,
  2026-12-07): `app.tsx` has a `Suspense` round the routes for that, inside `.app-page`.
- **The admin area** (`AdminDock`) closes every sidebar: the admin pages (`useAdminNavigation`:
  Settings, Projects, Events, Services, Market) as smaller items, and an Admin menu (`AppMenu`, the
  old apps menu) with the ones not shown as items and the server's actions (Update pipeline,
  Restart, Ynput Cloud). `splitAdminItems` decides which are items, in their order:
  `NavLayout.promoted`, else `DEFAULT_PROMOTED`. Menu id `app` is the one the `/appMenu` redirect
  (Ynput Cloud sign-in) reopens.
- **The sidebar's width is the user's** (`sidebarWidth.ts`, review 2026-12-03), not a layout's:
  dragging the gap between the sidebar and the page sets it (`SidebarResize`), from icons only
  (48px, names in tooltips) to 120px, remembered in this browser; a drag that ends nearer icons
  only than the narrowest width with names (64px) snaps to it, arrow keys step it and a double
  click sets AYON's 72px back. While a layout is edited an icons-only sidebar shows names (72px),
  so folders can be named. The styles size items from `--rail-width` on the sidebar. The sidebar's
  tooltips open to its right (`data-tooltip-position="right"`), at once when it shows icons only
  (`sidebarTooltipDelay`; review 2026-12-07).
- **When the sidebar is too short** nothing scrolls (Milan, 2026-11-25). The admin area gives way
  first: `NavRail` hands it the height its items leave (`footer(space)`), and it keeps the pages
  that fit, top down (`fitDocked`, counting the Admin button that then shows); the rest go into
  the Admin menu. Only when it is down to the Admin button do the items fold into More, from the
  last one. While the arrangement is edited nothing folds and the sidebar scrolls.
- **Arrangements** (`NavArrangement.tsx`): an addon's `NavigationLayouts` module may arrange the
  navigation. `NavArrangementHost` (in the app shell, around the top bar, the sidebar and the
  pages) loads it and hands it the open project, AYON's toasts, store and router; the module reports
  the arrangement for the context on screen (`NavArrangementState`: the `NavLayout` to show, its id,
  `ready`, `customize`, the controls' actions while it is edited, the pinned views) and renders its
  own controls. Without the module the navigation is as AYON lays it out and nothing is editable.
  The sidebar shows its places only once the first arrangement is there (`pending`, review
  2026-12-07), so they don't jump into place; it doesn't wait when nothing will arrange it (no
  licence known in this browser, no module, the module failed to load) nor longer than 4s.
  The addon's menu for it, if any, is a header item of its own (`header.item`). AYON knows
  nothing of how an arrangement is stored or chosen. While it is edited the page fades and greys
  behind the editing panel (`#root.nav-editing`, set by `NavArrangementHost`; Milan, 2026-12-10):
  all of `.app-page` but its tab row, with opacity and a grayscale filter, so the sidebar and the
  top bar it changes stand out. The page stays usable (views pin from the tab row's views menu).
- **Pinned views** (`pins/`, the arrangement's): a saved Overview, Products, Lists or Review view
  in a project, or at Home a My projects view or a view of a page an addon adds there with a
  `viewType` (Plan, Resources, Time, Reports; Milan, 2026-12-10) (`PinPage`: AYON's pages in
  `PINNED_PAGES` with the context they pin in, `builtInPinPages`; Home adds the addon pages in
  `useStudioNavigation`) pinned from the views menu (`ViewPinsProvider`, the pin on a saved view's
  row) becomes a tab right after its page's tab, in whichever sidebar item holds it
  (`withPinnedTabs`, `placePinnedTabs`), linking to `…/<page>?view=<id>`. The tab is the view's
  name: there is no renaming a tab (Milan, 2026-12-10: a second label for the same view).
  Project pins never show at Home, nor Home's in a project (`visiblePins`).
  `usePinnedViews` shows the arrangement's pins the user can read and reports how a change went;
  `pinsFrom` says whether a page's view type pins, so the page runs on `?view=` only then.
  `usePinnedTabRow` gives a page's tab row the pinned tabs' dot and menu. A pin change resolves
  `false` when it wasn't made: outside editing the module may ask to edit the arrangement first
  (Milan, 2026-12-10: a layout changes only while it is edited), so there the pin buttons and the
  tab menu's Unpin say so (`CUSTOMIZE_HINT`, "customize layout"), and Unpin leaves the open tab
  only once it is made. The page then runs on the same `ViewsProvider`, controlled (`PageViews`,
  `usePinnedViewSettings`): it never selects the view or writes the working view; changes
  are a draft per view in session storage (`pinned-view-drafts`, the dot on the tab) until Save
  changes, Save as new or Revert in the tab's menu (`PinnedTabMenu`, also on right-click). The
  menu doesn't move the tab: a pinned tab moves only by dragging while the layout is edited (Milan,
  2026-12-10).
  **Task progress is a view AYON ships** (`BUILT_IN_VIEWS` in `pins/types.ts`): the Overview with
  the folder's thumbnail, name and status pinned and a column per task type (Milan,
  2026-12-18), as a tab where the Task progress page's was, for everyone and without an
  arrangement. It is a pinned tab in everything but where it comes from: no saved view is loaded
  (`usePinnedViewSettings` takes its settings from `useBuiltInViewSettings`, made from the
  project's task types; its columns follow the rows in scope), its draft is kept per project
  (`builtInDraftId`: its columns are the project's task types), and its menu (`BuiltInTabMenu`)
  has Revert, the link, and Save as new view when views can be pinned (the copy is a project view,
  pinned; when the user declines to customize the layout the copy stays saved, unpinned, and the
  draft stays on the tab). It can't be unpinned: while the layout is edited it has the eye and
  hides as a page's tab does (`isSavedPin` is false for it). `/projects/<name>/tasks` redirects to
  it, and on its tab the remembered project tab is `tasks`, so the next project opens it too; the
  project menu keeps `?view=` of a built-in view when switching project, and Help opens the
  `tasks` article. It is the Overview's flat folder view (`groupBy: 'folder'`): Go to URI keeps
  that layout and selects the folder row (a task is a card there).
  The pages a view pins from lead their tab with that page's icon; a pinned tab has the same icon,
  smaller and dimmed, so it still says which page it opens wherever it is moved, and its name as
  any tab's (Milan, 2026-11-26: a lighter name was too quiet).
- **Full-page addon routes** (`project.route`, `studio.route`) hide the sidebar, header and trial
  banner through `HideOnAddonRoute` in `app.tsx`. Project routes use the same providers as tabs
  without the tab row or pinned views.
- **Legacy addon routes** (`Route` keyword modules) add `addon-route` to
  `#root`: the sidebar hides and the wrappers (`.app-body`, `.app-main`, `.app-page`) are
  `display: contents`, so the page lays out as before the sidebar existed. The review player is `position: fixed` without offsets: it relies on that.

## Contracts

- **Names** (Milan, 2026-11-26): a project's first item is **Overview** (id `production`): the
  whole project, products included, also for studios that don't track production in AYON. The
  Overview page's tab is **Folders & tasks** (module, path and view type stay `overview`), as the
  page doesn't show products. Below, "Overview" is that page.

- **Item ids are stable** and are what arrangements refer to: a core module key
  (`production`, `reviews`, `workfiles`), `addon:<addon>/<page id>`, `group:<addon>/<addon>` for
  an addon's main sidebar group (`<addon>`) and `group:<addon>/<name>` for its others
  (`<addon>/<name>`), `scheduler` for AYON's `schedule` group, `remote:<module>`,
  `classic:<addon>`. Don't derive them from labels or positions.
- **`filterNavigation` is the only filter** over the registry: access and the arrangement's hidden
  ids. Arrangements plug in through `NavLayout` there and in `splitAdminItems` (which admin pages
  are promoted from the Admin menu), nowhere else. It
  decides which items show; tabs keep their `accessLevels`, so the tab row can still redirect from a
  tab the user can't open.
- **Page placement** (`placePages.ts`; the SDK's `addon/src/sidebarGroups.ts`, review 2026-12-03):
  a sidebar group is an item its addon declares once (`sidebarGroups` in the manifest: id, title,
  icon, section, order); a page names the group it joins (`group`), its addon's or another's. Its
  tabs are the owner's pages, then the others', each in registry order. AYON's groups: `overview`
  (the first item: Overview, My work) and `schedule` (the Schedule item, which the planner's
  Schedule page joins). The registry holds the declared groups (`useSidebarGroups`), so a group
  whose addon loads after the pages that join it (also one without pages here) moves them in. A
  page without a group goes where `knownPages.ts` puts its module (legacy and classic pages, and
  addon pages from before groups, such as an older planner's Plan and Resources in
  `group:planner/planner`); a page whose group doesn't resolve (its addon missing, a typo) and
  any other page get an item of their own in `other`, with the `extension` icon, and the
  registry says why in the console once every manifest is in. A page is never dropped.
- **Sidebar order:** `NAV_SECTIONS`, then `order`, then registry order, a divider between
  sections; until an arrangement says otherwise.
- **Default positions** (Milan's "My layout", 2026-11-27): a project's sidebar is Overview;
  Review; Schedule, Time, Reports; Storyboards, Workfiles and the other pipeline pages. The known
  placements carry the order (`knownPages.ts`, `order`); a declared group carries its own.
- **AYON's own addons keep their places** (`defaultPlaces.ts`, Milan 2026-11-27): Review,
  Schedule/Planner, Time, Reports and Storyboards show in every studio, so the sidebar has the same
  shape everywhere; on Home only Planner and Time, the ones with a studio page (no "coming soon"
  placeholders, review 2026-12-03). One whose addon isn't in the bundle is faded
  (`disabled`: why, as its tooltip, `useAddonAvailability`): admins read from the Market whether it
  needs a licence, isn't installed or isn't in the bundle; others are asked to ask an admin. A
  place whose page explains the missing addon (Review's and Schedule's splash) still opens it;
  the others open nothing. Ids are the items' own, so arrangements treat a place as its item. A disabled item without tabs is kept by `filterNavigation`, is never active and isn't
  where an arrangement switch lands.
- **Editing an arrangement** is the module's; the navigation offers its controls while
  `NavArrangementState.edit` is there: the sidebar and the tab rows show every item and tab, hidden
  ones dimmed, each with an eye, and nothing folds into More or "+N". A pinned tab has Unpin in the
  eye's place: pinned shows, unpinned is gone, never pinned and hidden (Milan, 2026-12-10;
  `arrangeTabs` shows a pin an older edit hid). Drag reorders tabs in their
  row and items and dividers anywhere on the sidebar (the actions get the row as shown); Add
  divider and a button on each divider; the admin area shows every admin page, the Admin menu's
  dimmed, and its eye and drag move them. Right-click on the sidebar offers `customize`. Settings'
  own tab row isn't arranged (no eyes; decided 2026-11-25). On the sidebar nothing moves aside
  while dragging (`DropEntry`, `stayPut`, a copy follows the pointer): a line shows before or
  after, a ring that an item goes into another item (a folder of the two) or into a folder (Milan,
  2026-11-27, as Discord's folders), from where the pointer is on the entry (`underPointer`, and
  `onDragOver` too: a move reports the target it had before). `placeItem` gets the sidebar as
  shown (`RailRow`s, a folder's items with its id); without it entries only reorder (`moveItem`).
  While editing a folder is open in place, its name on its own line and Remove folder beside its
  icon. The user's groups of items are **folders** in the UI too (review 2026-12-03): a sidebar
  group is what an addon declares.
- **Showing it** (`arrange.ts`): `filterNavigation` hides items, `arrangeRail` lays out the
  sidebar: a `free` arrangement's order (an item it doesn't mention, such as an addon page
  installed since, goes after the last item of its section, hidden ones included, so it is in the
  same place while editing; else at the end), otherwise the sections with its order within each.
  Outside editing, a divider that separates nothing (at either end or after another one, as when
  the user can't see an item, or after the items folded into More) doesn't show. `arrangeTabs` lays
  out the tab rows (an unmentioned pin follows its page, other unmentioned tabs at the end),
  `folders` group items (`RailFolder`: their first icons in a square and the folder's name;
  pointing at it, or tabbing to it, opens its items a moment later in a flyout beside the
  sidebar, level with its tile (higher near the window's end; review 2026-12-03), over the page's
  own bars as a menu is, so nothing on the sidebar moves and folding counts only the tile; icons
  only, the folder's name heads it (the tile's tooltip doesn't show once it is open); a folded folder's
  items are in More one by one; its tile is active when one of its items is),
  `splitAdminItems` the promoted admin pages and
  `tint` (a `#rrggbb` colour, nothing else is taken) colours its selected item (and a folder's
  tile holding it) and Home's icon, not its sheet, where faded items would sink; in a project
  without one, the project's own colour (its data's `color`, `#rgb` or `#rrggbb`). The host remembers
  each context's tint in this browser, so the sidebar has its colour before the module loads. A hidden page still opens by its link; when another arrangement applies (its id) while a page or
  pinned tab it hides is open (and the one before showed it), the sidebar opens the item's first
  shown tab, or the arrangement's first item when it hides the item too. The first load and another
  project aren't a switch, nor is anything before `ready`. Pages find themselves in AYON's tabs,
  not in the arranged row, so a hidden or reordered tab doesn't lose its page.
- **A pinned tab shows only for a view the user can read**: one in the views list for its type
  (the list checks read access), not one a GET by id returns.
- **The Task progress tab's id in an arrangement is `tasks`** (`arrangedAs` on the tab, read by
  `tabId`), the old page's: an arrangement that hid or moved that tab does the same to this one, and
  the arranging module needs to know nothing about it. Saved pins are `view:<id>`.
- **A pinned tab is active by `?view=`**, not by path: `AppNavLinks` marks the page's own tab
  active only when no pinned tab of that page matches the parameter.

## Gotchas

- `AppNavLinks` and `NavRail` measure themselves after every render to fold (tabs into "+N", items
  into More). Compare with the current state before `setState`: an unconditional functional update
  in a layout effect loops ("Maximum update depth exceeded"). Tab titles are capped at 240px and
  `li`s don't shrink, so the measured widths are stable.
- A plain click on the selected sidebar item does nothing (`RailItem`): a page can change its URL
  without the router.
- A rail menu opens from `MoreAnchor`, a span beside the button; Escape focuses it and it hands the
  focus to its button.
- Creating a view needs `working: false`, or it replaces the user's working view of that type.
- A dragged tab or sidebar item is a link: after the drop the browser clicks what is under the
  pointer, so `swallowNextClick` drops that click at the window. Dragged tabs are keyed by tab id;
  index keys move the drag's transform onto another tab's element.
- A pinned tab's draft stores a cleared field as `null` (session storage is JSON and drops
  `undefined`); `applyDraft` leaves those fields out.
- A studio view created from a project page refreshes the studio list, not the project's, which
  holds studio views too: refetch the project's list before linking to the new view.
- Don't remount a page to reset it for another pinned view: the slicer flickers. Pages that keep
  local copies of view settings drop them when `controlledKey` changes (Products:
  `VPViewsContext`); Overview and Lists drop theirs when the settings change.
- An addon page reads the pinned view through the same context: `usePageViews` passes it the
  page's view type (`pageViewType`), which the controlled provider keeps while `viewType` is
  unset. `controlledView` (`{ id, label }`) names the saved view a pinned tab shows; a page that
  keeps data of its own per view reads it from there (Reports: a dashboard's cards are documents
  the view refers to, so a pinned dashboard opens read-only and is edited on the page). A
  page that writes settings it works out on mount gets the dot as soon as its tab opens: Plan
  works out `zoomLevel` from the timeline's range, so it moves the timeline to a view's saved
  zoom first and only then lets the range set the zoom. Addon pages in a project don't pin yet.

## Checking a change

- `tests/unit/navigationPlacement.spec.ts` (placement, filter, order, active item),
  `tests/unit/pinnedViews.spec.ts` (which pins show, links, drafts) and
  `tests/unit/navigationArrange.spec.ts` (showing an arrangement: items, dividers, tabs).
- `tests/e2e/permissions/navigation.spec.ts` (who sees which settings) and
  `tests/e2e/bundles/bundleAddons.spec.ts` (addon pages follow the user's bundle).
- Look at a project, Home, Settings, the Project manager, Inbox and a review session, as an admin and
  as a regular user, at 1920 and at 1280 × 600 (More) and 1024 (+N).
