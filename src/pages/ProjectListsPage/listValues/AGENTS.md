# List values

A list item can hold its own value for any attribute of the listed entity (`entity_list_items.attrib`),
not only for the list's own attributes. The Lists table shows these "list values" next to the entities'
values and compares them with the entities or another list. This is a powerpack feature: the behaviour
lives in the powerpack module `ListValues` (remote `slicer`, ayon-power-pack
`frontend/modules/slicer/src/ListValues`). Core keeps the data, generic table extension points, a view
setting slot, the rendering of compare columns and rows, and a community fallback.

## Data

`GetListItems` returns two maps per item (`getLists.ts`, typed in `EntityListItem`):

| Field | From | What |
| --- | --- | --- |
| `listAttrib` | edge `itemAttrib` (JSON) | values set on the list item (own attributes and overrides), the keys in edge `ownAttrib` |
| `entityAttrib` | edge `entityAttrib` (JSON) | the entity's values, inherited ones included |

There is deliberately no merged map in the cache (the edge's `attrib`, the entity's values with the
item's over them, is not queried): what a cell shows is resolved from these two by the module's
`resolveValues`, and keeping a third copy in step on every optimistic patch was only a source of drift.
The backend's `attrib.*` sort and filter keys use list values over entity values, `entityAttrib.*` the
entity's values only. Optimistic cache patches update one map each
(`shared/src/api/queries/entityLists/listItemValues.ts`).

The table loads only the attributes of its shown columns: both maps are queried with
`names` (the visible attribute and compare columns, the sorted ones), and `loadedAttribNames` on the
item says which (none: all of them). A column shown later is filled in for the loaded items
(`useAttribBackfill`, `fillListItemAttribs.ts`) instead of loading the pages again. Everything that
reads a whole list for the module (`useListItems` for the compare view, `loadAllItems`) queries
without `names`, so it gets all the attributes.

## Contract with the powerpack

`types.ts` is the contract. The powerpack keeps a copy of it, so change both sides together and bump
`LIST_VALUES_API_VERSION` on a breaking change (core falls back to `communityListValues` on a mismatch).
`ListValuesProvider` loads the module with `useLoadModule` (`skip` without a powerpack license,
`minVersion` = the first powerpack version with it, 1.6.8). A licensed powerpack that needs an update
gets `ListValuesOutdatedButton` and the compare actions toast the version they need
(`listValuesOutdatedMessage`) instead of the upsell. That is an installed version below `minVersion`
(`outdated`, with its current version), or no `ListValues` module in the production bundle (the
addon or its module doesn't load; no current version). A mismatched `apiVersion` falls back silently.

The module exports a hook (`useCompareView`), so `ListValuesProvider` renders nothing until the license
and the module are known: starting with the fallback and swapping in the module would change the hook
order, and remounting the page instead builds it twice.

What the module does, and what core gives it:

- `resolveValues` gives each row's `attrib`, `ownAttrib` (the rest is greyed as inherited) and marks
  (tooltips); `ListItemsDataContext` builds the rows (`getRowValues`). The module marks attributes by
  name; the page turns them into the table's `TableRow.cellMarks`, keyed by column id (`attrib_<name>`).
- `getEditTarget` routes attribute edits (`useUpdateListItems`). Compare columns with the entities'
  values send `meta.listValueTarget = 'entity'`; list attributes always go to the list item; fields
  only the entity has (status, assignees, ...) always go to the entity, and with the powerpack their
  headers show the entity type's icon (`ColumnConfig.headerIcon`). Several list item edits are saved in
  one bulk `PATCH /lists/{id}/items`. `readsEntityValue` (edit target is the entity, i.e. without the
  powerpack) switches sort and filter keys from `attrib.*` to `entityAttrib.*` (`entityValueFilter.ts`).
- The view's `editTarget` (the module's "List values" toolbar switch, stored in the `listValues`
  setting) reaches the module as `ListValuesContext.editTarget`, `'entity'` when the view has none (views
  saved before the switch keep editing the entities). Core fills that default, not the module: a newer
  module with an older core then still edits list values. `ListValuesProvider` owns that setting
  (each `useListsViewSettings` call keeps its own pending copy). `editsEntities` is what the module
  then does with the entities' attributes (an older module ignores the setting): it turns on the
  per-row attribute locks of the entities (`ignoreEntityAttribLocks`), and switching it clears the undo
  history, which would otherwise replay an edit to the other target. The admins' warning before
  changing a version's built-in attributes asks per edit, `CellEditingProvider.writesEntityAttrib`
  (`listValueTarget` or `readsEntityValue`), so list value edits never warn.
- `useCompareView(host)` (called in `ListItemsDataContext`) owns the compare choice, loads the compared
  list through `host.useListItems` (`useListItemsForListValues`, the page's RTK cache) whole and once,
  not filtered to the rows on screen (that would be a new request for every page), and returns the
  compared values with their tint, marks for the list's cells and the items only in the compared list
  ("Show entities from both lists"). Core renders the compare columns (`useCompareColumns`) and appends
  those items as rows with `TableRow.readOnly`.
- `Controls` (toolbar) and `CompareSettings` (Customize > Compare) are the module's components. The
  compare settings are stored in the view as one opaque `listValues` setting
  (`useListsViewSettings`); the module defines its shape. The list picker dialog is the module's, around
  core's `ListPicker` (`components/ListPicker`: the shared `ListPicker` from
  `shared/src/containers/ListPicker`, single select, with the page's list type).
- `getCellMenuItems` and `getColumnMenuItems` are the list value actions in the cell context menu and in
  attribute column header menus (`ColumnConfig.menuItems`); `useListValueActions` gives them the
  requests, loading every list item, toasts and the confirm dialog (`ListValueActionsHost`).
- Comparing from the lists sidebar is core's (`useCompareLists`): "Compare lists" in the menu and on
  the page when two lists of one entity type are selected, and "Compare with current list" when a list
  outside the selection is right-clicked (right-click doesn't change the selection there). It selects
  the shown list and calls the module's `compareWithList`; without the powerpack it opens the
  powerpack dialog. The compared list shows a compare tag left of its count (`ListsTable` `getRowTag`)
  and isn't offered again.

## Gotchas

- Compare column ids: `compare_attrib_<name>` (with the entities, sortable by `entityAttrib.<name>`) and
  `compare_list_attrib_<name>` (another list, read-only, not sortable). They set `after`, which places
  them next to their attribute column even in a saved column order (`ProjectTreeTable`
  `resolvedColumnOrder`) and keeps them out of the saved column settings: they are always shown, and
  a column resize or row height change would otherwise save them as hidden. Each pair gets
  `ColumnConfig.groupEdge` (start on the attribute column, end on the compare column).
- Rows only in the compared list: their row id is the compared list's item id, so they're not in
  `listItemsMap`. They are `TableRow.readOnly`, which the table enforces for every edit path (typing,
  multi-cell edits, paste, clear, undo), so no edit to them reaches `useUpdateListItems`. List item menu
  actions skip them; they offer "Add to this list" instead.
- The compared list is loaded in one query (`useListItemsForListValues`), so compare is limited to
  lists of up to 5000 items (`compareLimit.ts`, by the list's `count`). Bigger lists are disabled in
  the compare picker (`CompareListPicker`, by the picker's own list records: it also shows the lists
  the sidebar's filters hide) and in "Compare lists"; picked another way (a saved view), they aren't
  loaded and `ListItemsDataContext` turns compare off with a warning. A list the sidebar hasn't loaded
  has no count there, so `useCompareListTooBig` reads `hasNextPage` of its whole-list query, the one the
  module makes, and `useListItemsForListValues` never returns a part of a list.
- The table's entity lookup (`entitiesMap`, used for undo history, inherit and cell menus) is
  `tableEntitiesMap`, not `listItemsMap`: the list items with the values their cells show
  (`attrib`, `ownAttrib`), plus the rows only in the compared list. `useUpdateListItems` still routes
  edits with `listItemsMap`, whose `ownAttrib` is the entity's.
- The tint (`CellMark.highlight`) is a layer behind the cell, so the opacity of greyed values
  doesn't fade it; the cell is the td's first child with an id (`useCellContextMenu`).
- Paste derives the field from the column id, so a paste into a compare column arrives as a top-level
  attribute name. `useUpdateListItems` drops top-level attribute names for that reason.
