// @ynput/ayon-addon: the public API for addon frontends.
// Inside AYON this is always AYON's own copy (addons list it in their federation `shared` with
// `import: false`), so everything here works in every slot. What depends on the slot comes only
// from useSlot / the props of the contribution's component.

// slots and manifests (the manifest itself uses @ynput/ayon-addon/manifest, see there)
export type { SidebarGroup, SidebarGroupId, SidebarGroupMap, SidebarSection } from './sidebarGroups'
export type {
  Loader,
  SlotContext,
  SlotDeclaration,
  SlotDefinition,
  SlotExample,
  SlotMap,
  SlotName,
  SlotProps,
  StudioPageContext,
  HeaderItemContext,
  HeaderItemMeta,
  DetailsPanelTabContext,
  DetailsPanelTabMeta,
  DetailsPanelMenuItemContext,
  DetailsPanelMenuItemMeta,
  MenuItemMeta,
  MenuItemPosition,
  AddonMenuItem,
  ButtonMeta,
  DialogMeta,
  ButtonPieces,
  ButtonScope,
  DialogScope,
  PopoverScope,
  PopoverButtonScope,
  MenuPiece,
  RunPiece,
  ListDetailsTabContext,
  ListDetailsTabMeta,
  PanelTabMeta,
  ListMenuItemMeta,
  HeaderMenuItemMeta,
  ListsMenuItemContext,
  ListsMenuItemMeta,
  MenuKind,
  ProjectListMenuItemContext,
  ProjectListMenuItemMeta,
  ProjectTableCustomizeSectionContext,
  ProjectTableCustomizeSectionMeta,
  ProjectTableToolbarItemContext,
  ProjectTableColumnMenuItemContext,
  ProjectTableColumnMenuItemMeta,
  ProjectTableColumnMenuItemPieces,
  ProjectTableToolbarItemMeta,
  SlicerMenuItemContext,
  SlicerMenuItemMeta,
  SlicerRowRef,
  EntityMenuItemContext,
  EntityMenuItemMeta,
  TableCellContext,
  TableColumnFetch,
  TableColumnFetchArgs,
  TableColumnMeta,
  TableColumnTag,
  ShortcutTable,
  TableRowRef,
  TableShortcutContext,
  TableShortcutMeta,
  TableShortcutPieces,
  AppServiceContext,
  AppServiceMeta,
  UserDetailsContext,
  UserDetailsMenuItemContext,
  UserDetailsMenuItemMeta,
  UserDetailsSectionMeta,
  UserSelection,
  ProfileSectionContext,
  ProfileSectionMeta,
  ProjectSearchPickContext,
  ProjectSearchPickEntityType,
  ProjectSearchPickMeta,
  ProjectSearchPickResult,
  AddonSettingsAddon,
  AddonSettingsChanges,
  AddonSettingsContext,
  AddonSettingsSectionMeta,
  AddonSettingsTabMeta,
  AddonSettingsMenu,
  AddonSettingsMenuItem,
  BundlesPageBundle,
  BundlesContext,
  BundlesSectionMeta,
  StudioRouteContext,
} from './slots'
export type {
  Access,
  AddonUser,
  EntityListRef,
  EntityRef,
  EntityScope,
  FolderInfo,
  PageMeta,
  PageViews,
  ProjectPageMeta,
  ProjectFolders,
  ProjectFoldersScope,
  ProjectInfo,
  ProjectTablePage,
  ProjectTableScope,
  ProjectTableState,
  ProjectNameScope,
  QueryCondition,
  QueryFilter,
  ProjectScope,
  RouteMeta,
  SlicerScope,
  SlicerPanel,
  SlicerSelection,
  TableFilterEntity,
  TableGroupBy,
  UserRef,
  UserScope,
  UsersScope,
  VersionQueryArgs,
  ViewsScope,
} from './scopes'
export type {
  AddonInfo,
  AddonManifest,
  AnyContribution,
  CommonMeta,
  Contribution,
  ContributionFields,
  ContributionInput,
} from './contributions'
export { useSlot } from './useSlot'
export { EXPOSURE } from './exposure'
export { useContributions } from './registry'
export type { ContributionsResult } from './registry'
export { ContributionView, ContributionErrorBoundary } from './ContributionView'
export type { ContributionViewProps } from './ContributionView'
export { activateContribution, prefetchPiece, runContribution } from './pieces'
export { SlotOutlet, useSlotMenuItems } from './SlotOutlet'
export { ExampleView } from './ExampleViewLazy'
export type { ExampleViewProps } from './ExampleView'
export type { SlotMenuItem, SlotMenuItems, SlotOutletProps } from './SlotOutlet'
export { refreshTableColumn, addonColumnId, ADDON_COLUMN_PREFIX, cellValue } from './tableColumns'
export type { CellValue } from './tableColumns'
export { entityUrl, navigateToEntity } from './entityLinks'
export type { EntityLinkRef, EntityUrlOptions } from './entityLinks'
// AYON's details panel and viewer, opened from addon code
export { closeDetails, openDetails, openViewer } from './openInHost'
export type { ViewerTarget } from './openInHost'
// AYON's import dialog (CSV, Excel, pasted tables), for rows the addon's server imports
export { openImport } from './openImport'
export type { ImportFileType, ImportResult, ImportTarget } from './openImport'

// layout: the host's slicer and project list, placed by the addon
export { ProjectList, ProjectPageLayout, Slicer, StudioPageLayout } from './layout'
export type {
  ProjectListProps,
  ProjectPageLayoutProps,
  SlicerProps,
  StudioPageLayoutProps,
} from './layout'

// AYON's entity picker, usable anywhere
export { EntityPicker } from './EntityPicker'
export type { EntityPickerProps, PickableEntityType } from './EntityPicker'
export { ListPicker } from './ListPicker'
export type { ListPickerProps, PickableEntityListType, PickedEntityList } from './ListPicker'
// AYON's project table for given rows, usable anywhere
export { EntityTable } from './EntityTable'
export type {
  EntityTableColumn,
  EntityTableEntityType,
  EntityTableFilter,
  EntityTableFilterCondition,
  EntityTableProps,
  EntityTableSettings,
} from './EntityTable'
// AYON's menu under a button, for an addon's own "more" actions
export { MoreMenu } from './MoreMenu'
export type { MoreMenuProps } from './MoreMenu'
// AYON's header and frame of a panel tab (detailsPanel.tab, listDetails.tab)
export { DetailsPanelTabHeader, PanelTabHeader } from './PanelTabHeader'
export { ContributionTab } from './ContributionTab'
export type { ContributionTabProps, PanelTabSlotName } from './ContributionTab'
// AYON's panel with tabs: tools, its own tabs and a slot's (Review's session sidebar)
export { TabbedPanel } from './TabbedPanel'
export type {
  PanelTab,
  PanelTool,
  PanelToolButtonProps,
  PanelToolDivider,
  PanelToolElement,
  PanelToolItem,
  TabbedPanelProps,
  TabbedPanelSlot,
} from './TabbedPanel'
export type {
  DetailsPanelTabHeaderProps,
  PanelTabHeaderProps,
  TabHeaderFilter,
  TabHeaderFilterOption,
  TabHeaderSearch,
} from './PanelTabHeader'
// AYON's right-click menu, with the same items
export { useContextMenu } from './useContextMenu'
export type { OpenContextMenu } from './useContextMenu'

// globals: the same in every slot
export { dispatch, navigate, useUser } from './globals'
export type { AddonDispatch } from './hostBridge'
// the host's router and toasts: an addon's own copies would have no router or container
export { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
export { toast } from 'react-toastify'
// query params in the URL, through the QueryParamProvider AYON renders around every slot: no
// provider or router adapter in the addon
export {
  useQueryParam,
  useQueryParams,
  withDefault,
  StringParam,
  NumberParam,
  BooleanParam,
  ArrayParam,
  NumericArrayParam,
  DelimitedArrayParam,
  DelimitedNumericArrayParam,
  ObjectParam,
  NumericObjectParam,
  JsonParam,
  DateParam,
  DateTimeParam,
  createEnumParam,
  createEnumArrayParam,
  createEnumDelimitedArrayParam,
} from 'use-query-params'
export type {
  QueryParamConfig,
  QueryParamConfigMap,
  QueryParamOptions,
  UrlUpdateType,
} from 'use-query-params'
