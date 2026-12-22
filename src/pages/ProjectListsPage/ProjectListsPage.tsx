import {
  parseCellId,
  ROW_SELECTION_COLUMN_ID,
  useSelectionCellsContext,
  useAddonTableColumns,
} from '@shared/containers/ProjectTreeTable'
import { FC, useCallback, useEffect, useMemo, useRef } from 'react'
import { ListsProvider, useListsContext } from './context'
import { Splitter, SplitterPanel } from '@shared/components/Splitter'
import { Icon, Section, Spacer, Toolbar } from '@ynput/ayon-react-components'
import styled from 'styled-components'
import { ListsDataProvider } from './context/lists-data'
import ListsTable from './components/ListsTable/ListsTable'
import { ListItemsDataProvider } from './context/list-items-data'
import { useListItemsDataContext } from './context/list-items-data'
import { ListsAttributesProvider } from './context/lists-attributes'
import { useListsAttributesContext } from './context/lists-attributes'
import ListItemsTable from './components/ListItemsTable/ListItemsTable'
import ListItemsFilter from './components/ListItemsFilter/ListItemsFilter'
import { CustomizeButton, SyncButton } from '@shared/components'
import AddonToolbarItems from '@/remote/AddonToolbarItems'
import {
  SettingsPanelProvider,
  useProjectContext,
  useSettingsPanel,
  useSubtasksModulesContext,
} from '@shared/context'
import useTableQueriesHelper from '@pages/ProjectOverviewPage/hooks/useTableQueriesHelper'
import {
  CellEditingProvider,
  ColumnSettingsProvider,
  ProjectTableProvider,
  ProjectTableQueriesProvider,
  SelectedRowsProvider,
  SelectionCellsProvider,
  TreeTableExtraColumn,
  useCellEditing,
  useProjectDataContext,
  type ProjectTreeTableProps,
} from '@shared/containers/ProjectTreeTable'
import OverviewActions from '@pages/ProjectOverviewPage/components/OverviewActions'
import useExtraColumns from './hooks/useExtraColumns'
import { ListsTableSettings } from './components/ListsTableSettings/index.ts'
import useUpdateListItems from './hooks/useUpdateListItems'
import ReplaceListItemsDialog from './components/ReplaceListItemsDialog'
import ListItemDataDialog from './components/ListItemDataDialog'
import { Actions } from '@shared/containers/Actions/Actions'
import { ListsModuleProvider } from './context/lists-modules'
import OpenReviewSessionButton from '@pages/ReviewPage/OpenReviewSessionButton.tsx'
import { useNavigate, useParams, useLocation, useSearchParams } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '@state/store.ts'
import { UniqueIdentifier } from '@dnd-kit/core'
import useTableOpenViewer from '@pages/ProjectOverviewPage/hooks/useTableOpenViewer'
import ListsShortcuts from './components/ListsShortcuts.tsx'
import { MoveToFolderDialogContainer } from './components/MoveToFolderDialog'
import { useSlicerContext, useViewsContext, useViewsState } from '@shared/containers/index.ts'
import { getSidebarDefaultSize } from '@shared/containers/Slicer'
import DetailsPanelSplitter from '@components/DetailsPanelSplitter.ts'
import DndContextWrapper from './components/DndContextWrapper'
import { toast } from 'react-toastify'
import api from '@shared/api/index.ts'
import useReviewSessionCardsModules from './hooks/useReviewSessionCardsModules.tsx'
import ReviewCardsSettings from './components/ReviewCardsSettings/ReviewCardsSettings.tsx'
import { ReviewCardsSettingsProvider } from './context/review-cards-settings'
import { useReviewCardsSettingsContext } from './context/review-cards-settings'
import ProjectListsDetailsPanels from './components/ProjectListsDetailsPanels/ProjectListsDetailsPanels.tsx'
import { getCellIdForColumn } from './util/cellIds.ts'
import { useImportDialogContext } from '@containers/ImportDialog/context/ImportDialogProviderInstance'
import { TableExportButton } from '@shared/containers/TableExport'
import ListExportSource from './components/ListExportSource'
import { TableGridPlaylistSwitch } from './components/TableGridPlaylistSwitch/TableGridPlaylistSwitch.tsx'
import { getBundleModeFromUser } from '@shared/util/getBundleMode.ts'
import usePatchListsCaches from './hooks/usePatchListsCaches'
import { ListValuesProvider, useListValuesContext } from './context/list-values'
import { COMPARE_WITH_ENTITIES, type ListRef } from './listValues/types'
import useCompareColumns from './hooks/useCompareColumns'
import { CompareListPicker } from './components/ListPicker'
import { useListsDataContext } from './context/lists-data'
import type { ListRowContextMenuBuilder } from './hooks/useListContextMenu'
import { useCompareLists } from './hooks/useCompareLists'
import { isTooBigToCompare } from './listValues/compareLimit'
import { ListValuesOutdatedButton } from './listValues/ListValuesOutdatedButton'
import {
  COMPARE_ENTITY_COLUMN_PREFIX,
  COMPARE_LIST_COLUMN_PREFIX,
  ENTITY_FIELD_COLUMNS,
} from './listValues/columns'
import { getEntityTypeIcon } from '@shared/util'
import useListItemDeepLink from './hooks/useListItemDeepLink'
import { DEFAULT_LISTS_SORT, ListsSort, resolveListsSort } from './util'

type ProjectListsPageProps = {
  projectName: string
  entityListTypes?: string[]
  isReview?: boolean
}

// The review-addon provider renders a wrapper that doesn't fill the flex column,
// collapsing the table and hiding its scrollbar. Force its root to fill the height.
const ProviderFill = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  gap: var(--base-gap-large);
  width: 100%;

  /* not the table splitter, the only child too while no list is selected (no toolbar) */
  & > *:only-child:not(.p-splitter) {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    width: 100%;
  }

  /* the review addon shows its own empty state here while no session is selected: on a panel, not the page background */
  &:has(> .empty-placeholder:only-child) {
    background-color: var(--md-sys-color-surface-container-low);
    border-radius: var(--border-radius-m);
  }
`

const ProjectListsWithOuterProviders: FC<ProjectListsPageProps> = ({
  entityListTypes,
  isReview,
}) => {
  const [savedListsSort, setListsSort] = useViewsState<{ listsSort: ListsSort }, 'listsSort'>(
    'listsSort',
    DEFAULT_LISTS_SORT,
  )
  const { by, desc } = resolveListsSort(savedListsSort)
  const listsSort = useMemo(() => ({ by, desc }), [by, desc])

  // lists page does not support grouping yet
  const modules = undefined

  return (
    <ReviewCardsSettingsProvider>
      <ListsModuleProvider>
        <ListsDataProvider
          entityListTypes={entityListTypes}
          isReview={isReview}
          listsSort={listsSort}
          setListsSort={setListsSort}
        >
          <ListsProvider isReview={isReview}>
            <ListsAttributesProvider>
              <ListValuesProvider>
                <ListItemsDataProvider>
                  <ProjectListsWithInnerProviders isReview={isReview} modules={modules} />
                </ListItemsDataProvider>
              </ListValuesProvider>
            </ListsAttributesProvider>
          </ListsProvider>
        </ListsDataProvider>
      </ListsModuleProvider>
    </ReviewCardsSettingsProvider>
  )
}

type ProjectListsWithInnerProvidersProps = {
  isReview?: boolean
  modules?: any
}

const ProjectListsWithInnerProviders: FC<ProjectListsWithInnerProvidersProps> = ({
  isReview,
  modules,
}) => {
  const dispatch = useAppDispatch()
  const { projectName, ...projectInfo } = useProjectContext()
  const {
    selectedListId,
    contextMenuItems,
    attribFields,
    columns,
    onUpdateColumns,
    defaultColumnVisibility,
    ...props
  } = useListItemsDataContext()
  const { selectedList } = useListsContext()
  const { listAttributes } = useListsAttributesContext()
  const { resetWorkingView } = useViewsContext()
  const { setPinnedSlice } = useSlicerContext()
  const handleResetView = useCallback(async () => {
    setPinnedSlice(null)
    await resetWorkingView()
  }, [resetWorkingView, setPinnedSlice])
  const { SubtasksManager } = useSubtasksModulesContext()

  const { updateEntities, getFoldersTasks } = useTableQueriesHelper({
    projectName: projectName,
  })
  const { updateListItems } = useUpdateListItems({
    updateEntities,
    listItemsMap: props.listItemsMap,
  })
  const { reorderListItem } = useListItemsDataContext() // Get reorderListItem

  const listColumnConfig = useExtraColumns({
    // @ts-expect-error - we do not support product right now
    entityType: selectedList?.entityType,
  })

  // merge attribFields with listAttributes, plus the attributes only folders have for the folder
  // attribute columns (attribFields has the list entity's attributes only)
  const { attribFields: projectAttribFields } = useProjectDataContext()
  const hasFolderColumns = listColumnConfig.includeParents.includes('folder')
  const mergedAttribFields = useMemo(
    () => [
      ...listAttributes.map((a) => ({ ...a, scope: [selectedList?.entityType] })),
      ...attribFields,
      ...(hasFolderColumns
        ? projectAttribFields.filter(
            (field) =>
              field.scope?.includes('folder') && !attribFields.some((a) => a.name === field.name),
          )
        : []),
    ],
    [listAttributes, attribFields, selectedList, hasFolderColumns, projectAttribFields],
  )

  // list values: column header actions, entity field icons and the compare view columns
  const { isPowerFeature, readsEntityValue } = useListValuesContext()
  // list values are saved on the list items; only edits of the entities need the version warning
  const writesEntityAttrib = useCallback(
    (attrib: string, meta?: Record<string, any>) =>
      meta?.listValueTarget === 'entity' || readsEntityValue(attrib),
    [readsEntityValue],
  )
  const { compareView } = props
  const { compareColumns, compareColumnIds } = useCompareColumns({
    attribFields,
    compareValues: compareView.values,
    compareLabel:
      compareView.compareWith === COMPARE_WITH_ENTITIES
        ? 'Entity'
        : compareView.comparedList?.label,
    withEntities: compareView.compareWith === COMPARE_WITH_ENTITIES,
    entityType: selectedList?.entityType,
    columnVisibility: columns.columnVisibility || {},
    defaultColumnVisibility,
  })
  // columns addons contribute (tableColumn slot)
  const { columns: addonColumns, settingsColumns: addonSettingsColumns } =
    useAddonTableColumns('lists')
  const extraColumns = useMemo(
    () => [...listColumnConfig.extraColumns, ...compareColumns, ...addonColumns],
    [listColumnConfig.extraColumns, compareColumns, addonColumns],
  )
  const extraColumnsSettings = useMemo(
    () => [...listColumnConfig.extraColumnsSettings, ...addonSettingsColumns],
    [listColumnConfig.extraColumnsSettings, addonSettingsColumns],
  )
  const { getListValueColumnMenuItems } = props
  const columnsConfig = useMemo(() => {
    const config: ProjectTreeTableProps['columnsConfig'] = {}
    // with list values, these columns still show and change the entities' own values
    if (isPowerFeature && selectedList) {
      const { entityType } = selectedList
      for (const id of ENTITY_FIELD_COLUMNS) {
        config[id] = {
          headerIcon: {
            icon: getEntityTypeIcon(entityType),
            tooltip: `The ${entityType}'s own value: changing it changes the ${entityType} everywhere, not only in this list`,
          },
        }
      }
    }
    for (const { name } of attribFields) {
      const menuItems = getListValueColumnMenuItems(name)
      if (menuItems.length) config[`attrib_${name}`] = { menuItems }
    }
    // bind each compared attribute column and its compare column into one group
    for (const id of compareColumnIds) {
      const attrib = id.startsWith(COMPARE_ENTITY_COLUMN_PREFIX)
        ? id.slice(COMPARE_ENTITY_COLUMN_PREFIX.length)
        : id.slice(COMPARE_LIST_COLUMN_PREFIX.length)
      config[`attrib_${attrib}`] = { ...config[`attrib_${attrib}`], groupEdge: 'start' }
      config[id] = { groupEdge: 'end' }
    }
    return config
  }, [attribFields, getListValueColumnMenuItems, compareColumnIds, isPowerFeature, selectedList])

  const viewerOpen = useAppSelector((state) => state.viewer.isOpen)
  const handleOpenPlayer = useTableOpenViewer({ projectName: projectName })

  const SCOPES = useMemo(
    () => (selectedList?.entityType ? [selectedList.entityType] : []),
    [selectedList],
  )

  const hiddenListIds = useMemo(() => (selectedList ? [selectedList.id] : []), [selectedList])

  return (
    <SettingsPanelProvider>
      <ColumnSettingsProvider
        config={columns}
        onChange={onUpdateColumns}
        defaultColumnVisibility={defaultColumnVisibility}
        columnIdAliases={listColumnConfig.columnIdAliases}
      >
        <DndContextWrapper reorderListItem={reorderListItem}>
          {(dndActiveId) => (
            <ProjectTableQueriesProvider {...{ updateEntities: updateListItems, getFoldersTasks }}>
              <ProjectTableProvider
                projectName={projectName}
                // @ts-ignore
                attribFields={mergedAttribFields}
                projectInfo={projectInfo}
                users={props.users}
                modules={modules}
                // @ts-ignore
                entitiesMap={props.tableEntitiesMap}
                foldersMap={props.foldersMap}
                tasksMap={props.tasksMap}
                tableRows={props.listItemsTableData}
                expanded={{}}
                isInitialized={props.isInitialized}
                showHierarchy={false}
                isLoading={props.isLoadingAll}
                contextMenuItems={contextMenuItems}
                scopes={SCOPES}
                playerOpen={viewerOpen}
                onOpenPlayer={handleOpenPlayer}
                onResetView={(selectedList?.count || 0) > 0 ? handleResetView : undefined}
                hiddenListIds={hiddenListIds}
                onOpenFolder={(folderId, originalEvent) =>
                  props.getFolderLink(folderId, 'products')?.command({ originalEvent })
                }
                SubtasksManager={SubtasksManager}
                useParams={useParams}
                useNavigate={useNavigate}
                useLocation={useLocation}
                useSearchParams={useSearchParams}
                dispatch={dispatch}
              >
                <SelectionCellsProvider>
                  <SelectedRowsProvider>
                    <CellEditingProvider writesEntityAttrib={writesEntityAttrib}>
                      <ProjectLists
                        extraColumns={extraColumns}
                        columnsConfig={columnsConfig}
                        extraColumnsSettings={extraColumnsSettings}
                        parentColumns={listColumnConfig.parentColumns}
                        includeParents={listColumnConfig.includeParents}
                        columnIdAliases={listColumnConfig.columnIdAliases}
                        isReview={isReview}
                        dndActiveId={dndActiveId}
                      />
                      <ListsShortcuts />
                      <ReplaceListItemsDialog />
                      <ListItemDataDialog />
                      <MoveToFolderDialogContainer />
                    </CellEditingProvider>
                  </SelectedRowsProvider>
                </SelectionCellsProvider>
              </ProjectTableProvider>
            </ProjectTableQueriesProvider>
          )}
        </DndContextWrapper>
      </ColumnSettingsProvider>
    </SettingsPanelProvider>
  )
}

type ProjectListsProps = {
  extraColumns: TreeTableExtraColumn[]
  columnsConfig?: ProjectTreeTableProps['columnsConfig']
  extraColumnsSettings: any[]
  parentColumns: ReturnType<typeof useExtraColumns>['parentColumns']
  includeParents: ReturnType<typeof useExtraColumns>['includeParents']
  columnIdAliases: ReturnType<typeof useExtraColumns>['columnIdAliases']
  isReview?: boolean
  dndActiveId?: UniqueIdentifier | null // Added prop
}

const ProjectLists: FC<ProjectListsProps> = ({
  extraColumns,
  columnsConfig,
  extraColumnsSettings,
  parentColumns,
  includeParents,
  columnIdAliases,
  isReview,
  dndActiveId, // Destructure new prop
}) => {
  const dispatch = useAppDispatch()
  const user = useAppSelector((state) => state.user)
  const bundleMode = getBundleModeFromUser(user)
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { projectName } = useProjectContext()
  const { openForContext: openImportDialog } = useImportDialogContext()
  const { isPanelOpen, selectSetting, highlightedSetting } = useSettingsPanel()
  const { selectedList } = useListsContext()
  const {
    listItemsData,
    deleteListItemAction,
    refetch: refetchListItems,
    onSyncData,
    getFolderLink,
  } = useListItemsDataContext()

  const { selectedCells, setSelectedCells, setFocusedCellId, setAnchorCell, clearSelection } =
    useSelectionCellsContext()

  // list values (powerpack): the compare controls and the lists sidebar's menu items
  const {
    module: listValues,
    isPowerFeature,
    outdated,
    settings: listValuesSettings,
    setSettings: setListValuesSettings,
    editsEntities,
  } = useListValuesContext()
  const { compareView } = useListItemsDataContext()
  // undo replays an edit where edits go now: switching between list values and entities would
  // undo a list value onto the entity
  const { history } = useCellEditing()
  const clearHistory = history?.clearHistory
  useEffect(() => {
    clearHistory?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editsEntities])
  const { listsMap } = useListsDataContext()
  const shownList = useMemo<ListRef | undefined>(
    () =>
      selectedList && {
        id: selectedList.id,
        label: selectedList.label,
        entityType: selectedList.entityType,
      },
    [selectedList?.id, selectedList?.label, selectedList?.entityType],
  )
  // the list the shown one is compared with
  const comparedListId = selectedList ? compareView.comparedList?.id : undefined
  // compare lists from the sidebar menu
  const { canCompareLists, compareLists } = useCompareLists()
  const listMenuBuilders = useMemo<ListRowContextMenuBuilder[]>(
    () => [
      (_e, { selectedRows }) => {
        if (selectedRows.length !== 2) return undefined
        const [shown, compared] = selectedRows.map((id) => listsMap.get(id))
        if (!shown || !canCompareLists(shown, compared)) return undefined
        return {
          label: 'Compare lists',
          icon: 'compare_arrows',
          disabled: isTooBigToCompare(compared),
          powerFeature: isPowerFeature || outdated ? undefined : 'listValues',
          command: () => compareLists(shown, compared),
        }
      },
      // compare the shown list with a list right-clicked outside the selection
      (_e, { rowId, isSelected }) => {
        if (isSelected || rowId === comparedListId) return undefined
        const shown = selectedList && listsMap.get(selectedList.id)
        const compared = listsMap.get(rowId)
        if (!shown || !canCompareLists(shown, compared)) return undefined
        return {
          label: 'Compare with current list',
          icon: 'compare_arrows',
          disabled: isTooBigToCompare(compared),
          powerFeature: isPowerFeature || outdated ? undefined : 'listValues',
          command: () => compareLists(shown, compared),
        }
      },
    ],
    [
      listsMap,
      canCompareLists,
      compareLists,
      isPowerFeature,
      outdated,
      selectedList?.id,
      comparedListId,
    ],
  )
  const getListRowTag = useCallback(
    (listId: string) =>
      listId === comparedListId && (
        <Icon
          icon="compare_arrows"
          className="badge-icon"
          data-tooltip={`Comparing ${selectedList?.label} with this list`}
        />
      ),
    [comparedListId, selectedList?.label],
  )

  const handleGoToCustomAttrib = (attrib: string) => {
    // open settings panel and highlig the attribute
    selectSetting('columns', attrib)
  }

  const { gridHeight, displayStyle, onUpdateDisplayStyle, onUpdateDisplayStyleWithPersistence } =
    useReviewCardsSettingsContext()

  const pageDisplayStyle = isReview ? displayStyle : 'table' // force table view for non-review pages, as we do not have cards modules for them

  const {
    ReviewSessionCards,
    ReviewSessionCardsProvider,
    ReviewSessionCardsControlsLeft,
    ReviewSessionCardsControlsRight,
    useReviewSessionCards,
    outdated: reviewSessionCardsOutdated,
    allModulesLoaded: reviewModulesLoaded,
  } = useReviewSessionCardsModules({ skip: !isReview })

  const handleOpenPlayer = useTableOpenViewer({ projectName: projectName })

  const patchListsCaches = usePatchListsCaches({ listId: selectedList?.id || '' })

  // select and scroll to the items named by listItemId url params
  const { scrollToRowId, onScrolledToRow } = useListItemDeepLink()
  // last selection reported by the review cards
  const cardsSelectionRef = useRef<string[]>([])

  // if the addon is outdated, make sure we land in table view
  useEffect(() => {
    if (!reviewSessionCardsOutdated) return
    onUpdateDisplayStyle('table')
    onUpdateDisplayStyleWithPersistence('table')
  }, [reviewSessionCardsOutdated])

  // only the first visit: the splitter keeps the sizes the user drags to
  const sidebarSize = getSidebarDefaultSize()

  return (
    <main style={{ gap: 4 }}>
      <Splitter
        layout="horizontal"
        style={{ width: '100%', height: '100%' }}
        stateKey="overview-splitter-table"
        stateStorage="local"
      >
        <SplitterPanel size={sidebarSize} minSize={2} style={{ maxWidth: 600 }}>
          <Section wrap>
            <ListsTable
              isReview={isReview}
              rowContextMenuBuilders={listMenuBuilders}
              getRowTag={getListRowTag}
            />
          </Section>
        </SplitterPanel>
        <SplitterPanel size={100 - sidebarSize}>
          <Section wrap direction="column" style={{ height: '100%' }}>
            <ProviderFill>
              <ReviewSessionCardsProvider
                projectName={projectName}
                router={{
                  useParams,
                  useNavigate,
                  useLocation,
                  useSearchParams,
                }}
                api={api}
                toast={toast}
                gridSize={gridHeight}
                playlistView={pageDisplayStyle === 'playlist'}
                onSelectionChange={(versionIds) => {
                  const cardsHadSelection = cardsSelectionRef.current.length > 0
                  cardsSelectionRef.current = versionIds
                  // the cards also report an empty selection while they load,
                  // only clear a selection they made (keeps e.g. listItemId links selected)
                  if (versionIds.length === 0) {
                    if (cardsHadSelection) clearSelection()
                    return
                  }

                  const areRowsSelected = Array.from(selectedCells).some(
                    (cellId) => parseCellId(cellId)?.colId === ROW_SELECTION_COLUMN_ID,
                  )

                  const columnToSelect = areRowsSelected ? ROW_SELECTION_COLUMN_ID : 'name'

                  const cellIds = versionIds
                    .map((versionId) =>
                      getCellIdForColumn(listItemsData, versionId, columnToSelect),
                    )
                    .filter((id) => id !== null)

                  setSelectedCells(new Set(cellIds))
                }}
                onOpenDetails={(versionId) => {
                  const cellId = getCellIdForColumn(
                    listItemsData,
                    versionId,
                    ROW_SELECTION_COLUMN_ID,
                  )
                  if (!cellId) return

                  const position = parseCellId(cellId)
                  setSelectedCells(new Set([cellId]))
                  setFocusedCellId(cellId)
                  setAnchorCell(position)
                }}
                onOpenInViewer={(state) => {
                  handleOpenPlayer(state, { quickView: true })
                }}
                getFolderLink={getFolderLink}
                onItemsChanged={(clips, promise, type) => {
                  // backwards compatibility for old review addon versions
                  if (!clips) {
                    refetchListItems()
                    return
                  }

                  if (type === 'add') {
                    void promise?.then(() => {
                      refetchListItems()
                      patchListsCaches(clips, 'add')
                    })
                  } else if (type === 'delete') {
                    patchListsCaches(clips, 'delete')
                  } else if (type === 'reorder') {
                    patchListsCaches(clips, 'reorder')
                  } else if (type === 'replace') {
                    refetchListItems()
                  } else if (type === 'update') {
                    refetchListItems()
                  }
                }}
              >
                {selectedList && (
                  <Toolbar>
                    <OpenReviewSessionButton
                      projectName={projectName}
                      disabled={listItemsData.length === 0}
                    />
                    {reviewModulesLoaded && pageDisplayStyle !== 'table' && (
                      <ReviewSessionCardsControlsLeft />
                    )}
                    {pageDisplayStyle === 'table' && (
                      <>
                        <OverviewActions items={['undo', 'redo', deleteListItemAction]} />
                        <ListItemsFilter
                          // @ts-ignore
                          entityType={selectedList.entityType}
                          projectName={projectName}
                        />
                        {!isPowerFeature && outdated ? (
                          <ListValuesOutdatedButton outdated={outdated} />
                        ) : (
                          <listValues.Controls
                            view={compareView}
                            shownList={shownList}
                            ListPicker={CompareListPicker}
                            settings={listValuesSettings}
                            onSettingsChange={setListValuesSettings}
                          />
                        )}
                      </>
                    )}
                    {
                      // sync button for list items
                      pageDisplayStyle === 'table' && (
                        // we do automatic patching for list and link changes 'entity_list.changed'
                        <SyncButton onSync={onSyncData} topics={[]} />
                      )
                    }
                    {isReview && reviewModulesLoaded && (
                      <>
                        <Spacer />
                        <ReviewSessionCardsControlsRight
                          groupingDisabled={pageDisplayStyle === 'table'}
                        />
                      </>
                    )}
                    <TableExportButton
                      onImport={() =>
                        openImportDialog(
                          'entity_list_item',
                          projectName,
                          selectedList?.id,
                          selectedList?.label,
                        )
                      }
                    />
                    <ListExportSource parentColumns={parentColumns} />
                    <Actions
                      entities={[
                        {
                          id: selectedList.id,
                          projectName,
                          entitySubType: `${selectedList.entityType}:${selectedList.entityListType}`,
                        },
                      ]}
                      entityType={'list'}
                      isLoadingEntity={false}
                      entitySubTypes={[`${selectedList.entityType}:${selectedList.entityListType}`]}
                      onNavigate={navigate}
                      onSetSearchParams={setSearchParams}
                      searchParams={searchParams}
                      featuredCount={0}
                      bundleMode={bundleMode}
                      align="right"
                    />
                    {!reviewSessionCardsOutdated && isReview && (
                      <TableGridPlaylistSwitch
                        value={pageDisplayStyle}
                        onChange={(style) => {
                          onUpdateDisplayStyle(style)
                          onUpdateDisplayStyleWithPersistence(style)
                        }}
                      />
                    )}
                    <AddonToolbarItems
                      page="lists"
                      list={{
                        id: selectedList.id,
                        label: selectedList.label,
                        entityType: selectedList.entityType,
                      }}
                    />
                    <CustomizeButton />
                  </Toolbar>
                )}
                <Splitter
                  layout="horizontal"
                  stateKey="overview-splitter-settings"
                  stateStorage="local"
                  style={{ width: '100%', flex: 1, minHeight: 0, overflow: 'hidden' }}
                  gutterSize={isPanelOpen && selectedList ? 4 : 0}
                >
                  <SplitterPanel size={82}>
                    <DetailsPanelSplitter
                      layout="horizontal"
                      stateKey="overview-splitter-details"
                      stateStorage="local"
                      style={{ width: '100%', height: '100%' }}
                    >
                      <SplitterPanel size={70}>
                        {selectedList && isReview && pageDisplayStyle !== 'table' ? (
                          reviewModulesLoaded && <ReviewSessionCards />
                        ) : (
                          <ListItemsTable
                            extraColumns={extraColumns}
                            extraColumnsSettings={extraColumnsSettings}
                            parentColumns={parentColumns}
                            includeParents={includeParents}
                            isReview={isReview && !reviewSessionCardsOutdated}
                            dndActiveId={dndActiveId} // Pass prop
                            viewOnly={(selectedList?.accessLevel || 0) < 20}
                            columnsConfig={columnsConfig}
                            scrollToRowId={scrollToRowId}
                            onScrolledToRow={onScrolledToRow}
                          />
                        )}
                      </SplitterPanel>
                      <SplitterPanel
                        size={30}
                        style={{
                          zIndex: 300,
                          minWidth: 300,
                        }}
                        className="details"
                      >
                        <ProjectListsDetailsPanels
                          displayStyle={pageDisplayStyle}
                          dispatch={dispatch}
                          useReviewSessionCards={useReviewSessionCards}
                        />
                      </SplitterPanel>
                    </DetailsPanelSplitter>
                  </SplitterPanel>
                  {isPanelOpen && selectedList ? (
                    <SplitterPanel
                      size={18}
                      style={{
                        zIndex: 500,
                      }}
                    >
                      {pageDisplayStyle === 'table' ? (
                        <ListsTableSettings
                          extraColumns={extraColumnsSettings}
                          parentColumns={parentColumns}
                          columnIdAliases={columnIdAliases}
                          highlightedSetting={highlightedSetting}
                          onGoTo={handleGoToCustomAttrib}
                        />
                      ) : (
                        <ReviewCardsSettings />
                      )}
                    </SplitterPanel>
                  ) : (
                    <SplitterPanel style={{ maxWidth: 0 }}></SplitterPanel>
                  )}
                </Splitter>
              </ReviewSessionCardsProvider>
            </ProviderFill>
          </Section>
        </SplitterPanel>
      </Splitter>
    </main>
  )
}

export default ProjectListsWithOuterProviders
