import type { SlotName } from './slots'

/** What tools and the generated AGENTS.md say about a slot, next to its types in SlotMap. */
export interface SlotDoc {
  /** the manifest helper */
  helper: string
  /** where it shows */
  where: string
  /** when its code loads */
  loads:
    | 'first shown'
    | 'with the page'
    | 'first click'
    | 'menu open / click'
    | 'first click (component: with the page)'
    | 'first click (component: with the tab)'
    | 'key press'
    | 'at startup'
    | 'when the route opens'
}

export const SLOT_DOCS: { readonly [S in SlotName]: SlotDoc } = {
  'project.page': {
    helper: 'projectPage',
    where: "a tab on the project page, /projects/<project>/<id>",
    loads: 'first shown',
  },
  'studio.page': {
    helper: 'studioPage',
    where: "a tab on the dashboard, /dashboard/<id>",
    loads: 'first shown',
  },
  'project.route': {
    helper: 'projectRoute',
    where: "a full-page view of a project, /projects/<project>/<path>, without AYON's header",
    loads: 'when the route opens',
  },
  'studio.route': {
    helper: 'studioRoute',
    where: "a full-page view at studio level, /<path>, without AYON's header",
    loads: 'when the route opens',
  },
  'header.item': {
    helper: 'headerItem',
    where: "an item in the main header, left (after Home) or right (before chat)",
    loads: 'first click (component: with the page)',
  },
  'detailsPanel.tab': {
    helper: 'detailsPanelTab',
    where: "a tab in the details panel, for the entity types listed",
    loads: 'first shown',
  },
  'listDetails.tab': {
    helper: 'listDetailsTab',
    where: "a tab in a list's details panel (Lists, Reviews) and in a review session's sidebar, for the list types listed",
    loads: 'first shown',
  },
  'detailsPanel.menuItem': {
    helper: 'detailsPanelMenuItem',
    where: "an item in the details panel's more menu",
    loads: 'menu open / click',
  },
  'activityFeed.headerItem': {
    helper: 'activityFeedHeaderItem',
    where: "an item in the more menu of the details panel's Activity tab, or a button in its header, for the entity types listed",
    loads: 'first click (component: with the tab)',
  },
  tableColumn: {
    helper: 'tableColumn',
    where: "a read-only column in the Overview, Products and Lists tables",
    loads: 'with the page',
  },
  entityMenuItem: {
    helper: 'entityMenuItem',
    where: "an item in the project tables' cell right-click menu, for the selected entities",
    loads: 'menu open / click',
  },
  'projectList.menuItem': {
    helper: 'projectListMenuItem',
    where: "an item in the project list's right-click menu and/or more dropdown",
    loads: 'menu open / click',
  },
  'lists.menuItem': {
    helper: 'listsMenuItem',
    where: "an item in the lists panel's right-click menu and/or more dropdown, for its list types",
    loads: 'menu open / click',
  },
  'slicer.menuItem': {
    helper: 'slicerMenuItem',
    where: "an item in the slicer's right-click menu and/or panel more dropdown",
    loads: 'menu open / click',
  },
  'projectTable.toolbarItem': {
    helper: 'projectTableToolbarItem',
    where: "an item in the project tables' toolbar, before Customize",
    loads: 'first click (component: with the page)',
  },
  'projectTable.columnMenuItem': {
    helper: 'projectTableColumnMenuItem',
    where: "an item in a project table column header's more menu, after Group by",
    loads: 'menu open / click',
  },
  'projectTable.customizeSection': {
    helper: 'projectTableCustomizeSection',
    where: "a section in the project tables' Customize panel",
    loads: 'first shown',
  },
  'table.shortcut': {
    helper: 'tableShortcut',
    where: "a key pressed in a cell of the project tables or the slicer, project list, lists and versions tables",
    loads: 'key press',
  },
  'app.service': {
    helper: 'appService',
    where: "nowhere: code with no UI, mounted once while AYON is open",
    loads: 'at startup',
  },
  'userDetails.section': {
    helper: 'userDetailsSection',
    where: "a section in the user details panel (Settings → Users), below AYON's forms",
    loads: 'first shown',
  },
  'userDetails.menuItem': {
    helper: 'userDetailsMenuItem',
    where:
      "an item in the user details panel's more menu (Settings → Users) and/or the users table's right-click menu",
    loads: 'menu open / click',
  },
  'profile.section': {
    helper: 'profileSection',
    where:
      "a section on the signed-in user's profile page (Account → Profile), next to AYON's profile form (below it on narrow screens)",
    loads: 'first shown',
  },
  'addonSettings.section': {
    helper: 'addonSettingsSection',
    where:
      'a section above the settings in the settings editor (Studio settings, Project settings)',
    loads: 'first shown',
  },
  'addonSettings.tab': {
    helper: 'addonSettingsTab',
    where:
      "a tab in the settings editor's side panel (Studio settings, Project settings), after its Changes tab",
    loads: 'first shown',
  },
  'bundles.section': {
    helper: 'bundlesSection',
    where:
      'a section on the Bundles page (Studio settings → Bundles): a row below the toolbar of the selected bundle',
    loads: 'with the page',
  },
  'projectSearch.pick': {
    helper: 'projectSearchPick',
    where:
      "the entity picker's search bar, and its results in place of the picker's columns while there is a query",
    loads: 'first shown',
  },
}
