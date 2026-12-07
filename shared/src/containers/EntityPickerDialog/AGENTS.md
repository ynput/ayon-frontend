# Entity picker

`EntityPickerDialog` picks folders, tasks, products, versions, representations or workfiles from one column per level
of the hierarchy (`util/entityHierarchies.ts`), for example folder → product → version. Callers: Move entity, Links
manager, Replace list items, Upload version, and addons (`AddonEntityPicker`, and the shared module in `src/remote`).
Addons render the dialog with its props, so treat the props as public API: add props, don't rename or remove them.

## Data
- Folders come from the project's folders context and are filtered on the client. The other columns are server pages
  (`useGetSearchedEntitiesLinksInfiniteQuery`). A column's parents are the selected rows of the column above it, or
  all its loaded rows when nothing is selected.
- Outside a matching project (dashboard, header, addons) the dialog brings its own `ProjectContextProvider` and
  `ProjectFoldersContextProvider` (see the wrapper in `EntityPickerDialog.tsx`).
- `onSubmit(ids, entities)`: the entities are taken from the loaded rows, search results and search picks. An id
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
- With a Power Pack licence and Power Pack ≥ `PROJECT_SEARCH_MIN_VERSION`, a search bar sits on top. Without them
  there is no bar; the search in each column header stays. Types: `PROJECT_SEARCH_ENTITY_TYPES`. Representations
  and workfiles aren't indexed.
- The core calls `GET /api/addons/powerpack/{version}/projects/{project}/search` itself (`api/queries/projectSearch`).
  The result mapping lives in core so other features (mentions) can reuse it. The endpoint returns 501 without a
  search index; that shows as the table error.
- While there is a query, one flat table of the target type replaces the columns. The columns are hidden, not
  unmounted, so they keep their scroll. A row picked there is kept by `useSearchPicks` while it stays selected. When the
  query is cleared (the clear button, or the first Escape), the picks are shown like an initial selection: parent
  folder (and product for versions) selected, the tree expanded and the last pick scrolled into view. Multi-select
  merges the parents. With the bar, scrolling to a row doesn't take the focus from it (`focusScrolledRow`).
- The query, its debounce, the gate and the results table live in `useProjectSearch`. Picks, `searchedIds`, revealing and
  the clear-reveals wrapper of `setQuery` live in `useSearchPicks`.
- The version in the URL comes from the bundle (`getBundleAddonVersion`), not from the remote modules: a dev override
  reports `x.y.z+dev`, which the REST route doesn't know.
- Not realtime: one request per debounced query, short cache.

## Reviewables
- `showReviewablesSwitch` filters products and versions on the server (`hasReviewables: true`; `false` means "without
  reviewables", so the hook sends `true` or nothing). `reviewableRequired` disables versions without reviewables.
- Search version results carry `hasReviewables` from the Power Pack endpoint. With the switch on, the hook sends
  `reviewables_only`, so the server leaves versions without reviewables out before the 50 result limit. Product
  targets aren't filtered in search.
- Turning the switch off usually clears the selection: the selected product falls off the first unfiltered page and
  is pruned. That was accepted in review (#2323); don't add a validation query for it.

## Checking a change
- Replace version on a list (multi-select, initial folder + product + version), Move folder (`disabledIds`, which
  include the moved folders' subfolders, because flat results have no disabled parent), Links
  manager, Upload version (folder + task).
- With and without a Power Pack licence. Search, pick, clear the query: the pick stays selected and is shown in the tree.
