# Entity picker

`EntityPickerDialog` picks folders, tasks, products, versions, representations or workfiles from one column per level
of the hierarchy (`util/entityHierarchies.ts`), for example folder → product → version. Callers: Move entity, Links
manager, Replace list items, Upload version, and addons (`AddonEntityPicker`, and the shared module in `src/remote`).
Addons render the dialog with its props, so treat the props as public API: add props, don't rename or remove them.

## Search first
- With a project search (Power Pack, below) the dialog opens on it: the field is focused, and before anything is
  typed it shows what can be found and a "Browse project" button. "Browse project" (also in the footer) shows the
  columns; the footer's "Search project" goes back. A query shows its results in either view.
- Switching to the columns clears the query, so the search picks are revealed in them like any cleared query.
- An `initialSelection` (without `initialQuery`) opens on the columns, at the selection. Without a search the
  columns are all there is.

## Browsing the project (no `entityType`)
- Without `entityType` the dialog works like a file browser: the folder tree, then the tasks and products of the
  selected folders, then the versions of the selected products. Columns appear as the selection opens them.
- A task selection clears products and versions, a product selection clears tasks: one path at a time.
- Deselecting every folder clears tasks, products and versions, and deselecting every product clears versions: a
  hidden column keeps no selection. A product matched by name (`usePreserveChildSelectionByName`, `exclusive`)
  is dropped when the user picked a task while the products loaded.
- It picks the deepest selected row whose type is in `entityTypes` (default folder, task, version); a product only
  opens its versions. `onSubmit` gets the picked type as its third argument.
- The project search covers all of `entityTypes`, and `initialQuery` opens the dialog searching. A single pick
  replaces the pick of any other type.
- Mentions use it for "Search project…" (`MentionEntityPicker`).

- Escape closes the picker only: its `onClose` stops the key, so the document listeners behind it (the
  overview table, the details panel) don't see it.

## Data
- Folders come from the project's folders context and are filtered on the client. The other columns are server pages
  (`useGetSearchedEntitiesLinksInfiniteQuery`). A column's parents are the selected rows of the column above it, or
  all its loaded rows when nothing is selected.
- Outside a matching project (dashboard, header, addons) the dialog brings its own `ProjectContextProvider` and
  `ProjectFoldersContextProvider` (see the wrapper in `EntityPickerDialog.tsx`).
- `onSubmit(ids, entities)`: the entities are taken from the loaded rows and search picks. An id
  that is in none of them comes back as `undefined`.

## Selection rules
Two hooks keep the selection right. They are effects that run in this order, and the order matters.
- `usePreserveChildSelectionByName`: when a parent selection changes, the children are selected again by name in the
  new parent (select v003 in another product and stay on v003). A child whose selection changed in the same update as
  its parent was set on purpose, so it isn't matched by name (that's how the search reveal sets folder and product).
- `useDeselectHiddenRows`: the loaded rows are the source of truth. A selected id that a search, a page or the
  reviewables switch removed is deselected. Exceptions: folders (always fully loaded), the initial selection while
  pages that could still bring it in are left, and `searchedIds` (selected search picks and their products: the
  product can be on a page that isn't loaded).
- Both hooks are paused while search results replace the columns. When they resume, they compare with the selection
  from before the search.
- The tree expands to the initial folders once (`useExpandedWithInitialFolders`). Later expansions call `setExpanded`
  with `getExpandedFoldersFromIds`.

## Project search
- The search comes from an addon, through the `projectSearch.pick` slot (`@ynput/ayon-addon`, `addon/src/slots.ts`).
  Power Pack contributes it. The picker uses the first contribution; a `powerFeature` one needs a Power Pack
  licence. Without one there is no search bar; the search in each column header stays. Types: folder, task,
  product, version (`useProjectSearchPick`). Representations and workfiles aren't indexed.
- The addon draws the field, the results and the preview, and does the requests. The picker owns the query and
  the selection (`useSearchPicks`): it passes `query`, `selectedIds`, `getDisabledReason`, and gets `onToggle` /
  `onSubmit` with the result. The picker checks the disabled reason itself too; a selected result can always be
  deselected. `onSubmit` picks only that result, like a double-click on a row. Results are mapped to the picker's
  rows by `util/searchResultToLink`.
- While searching the dialog is at least 1200px wide, so a folder picker has room for the preview; the addon hides
  the preview when its container is narrower. The reviewables switch sits in the footer, so the search field is
  the first thing in the body.
- While there is a query, the addon's results replace the columns. The columns are hidden, not unmounted, so they
  keep their scroll. A result toggled there is kept by `useSearchPicks` while it stays selected. When the query is
  cleared, the picks are shown like an initial selection: parent folder (and product for versions) selected, the
  tree expanded (from all the project's folders, not the column-filtered ones) and the last pick scrolled into
  view. Multi-select merges the parents. With the search, scrolling to
  a row doesn't take the focus from the field (`focusScrolledRow`).
- Disabled results: `disabledIds` (with their messages) and, with `reviewableRequired`, versions without
  reviewables. Flat results don't inherit a disabled parent, so callers list the children too (Move folder).
- Older AYON without the slot skips the contribution; older Power Pack without it gives no contribution. Either way
  the picker works without search.

## Reviewables
- `showReviewablesSwitch` filters products and versions on the server (`hasReviewables: true`; `false` means "without
  reviewables", so the hook sends `true` or nothing). `reviewableRequired` disables versions without reviewables.
- Search results carry `version.hasReviewables`. With the switch on, the picker passes `reviewablesOnly` and the
  addon leaves versions without reviewables out on the server, before its result limit. Product targets aren't
  filtered in search.
- Turning the switch off usually clears the selection: the selected product falls off the first unfiltered page and
  is pruned. That was accepted in review (#2323); don't add a validation query for it.

## Checking a change
- Replace version on a list (multi-select, initial folder + product + version), Move folder (`disabledIds`, which
  include the moved folders' subfolders, because flat results have no disabled parent), Links
  manager, Upload version (folder + task).
- With and without a Power Pack licence. Search, pick, clear the query: the pick stays selected and is shown in the tree.
