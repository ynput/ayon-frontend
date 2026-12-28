// libraries
import { Splitter, SplitterPanel } from '@shared/components/Splitter'
import { FC, useCallback, useMemo } from 'react'
import styled from 'styled-components'

// state
import {
  Slicer,
  SLICER_PAGES_CONFIG,
  useSlicerContext,
  useSlicerSplitter,
  type GetSlicerCountsSource,
} from '@shared/containers/Slicer'

// arc
import { Section, SortingDropdown, Toolbar } from '@ynput/ayon-react-components'
import SearchFilterWrapper from './containers/SearchFilterWrapper'
import ProjectOverviewTable from './containers/ProjectOverviewTable'
import { CustomizeButton, SyncButton, buildScopes } from '@shared/components'
import AddonToolbarItems from '@/remote/AddonToolbarItems'
import ProjectOverviewDetailsPanel from './containers/ProjectOverviewDetailsPanel'
import { ProjectNewEntityHost } from '../ProjectPage/ProjectNewEntityHost'
import { Actions } from '@shared/containers/Actions/Actions'
import {
  getCellId,
  ROW_SELECTION_COLUMN_ID,
  useColumnSettingsContext,
  useGetGroupedFields,
  useSelectionCellsContext,
} from '@shared/containers/ProjectTreeTable'
import { useProjectOverviewContext } from './context/project-overview'
import ProjectOverviewSettings from './containers/ProjectOverviewSettings'
import { useGlobalContext, useProjectFoldersContext, useSettingsPanel } from '@shared/context'
import OverviewActions from './components/OverviewActions'
import ExpandRowsButton from './components/ExpandRowsButton'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { DetailsPanelEntityData } from '@shared/api'
import { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
import DetailsPanelSplitter from '@components/DetailsPanelSplitter'
import useGoToEntity from '../../hooks/useGoToEntity'
import { useImportDialogContext } from '@containers/ImportDialog/context/ImportDialogProviderInstance'
import OverviewExportSource from './components/OverviewExportSource'
import { TableExportButton } from '@shared/containers/TableExport'
import { getBundleModeFromUser } from '@shared/util'
import { useEntityListsContext } from '@pages/ProjectListsPage/context'
import type { OnAddToList } from '@shared/containers/Slicer'
import type { SimpleTableRow } from '@shared/containers/SimpleTable'
import { MoveEntityDialog } from '@shared/containers/MoveEntityDialog'
import type { OnMoveComplete } from '@shared/containers/MoveEntityDialog'

// the tasks resolver task filter does not whitelist folder_type — use the
// folder-scope folderType chip instead (goes through folderFilter)
const SCOPES = buildScopes(['task', 'folder'], { task: ['folderType'] })

const GroupByDropdown = styled(SortingDropdown)<{
  $disableSortOrder?: boolean
}>`
  flex-shrink: 0;

  /* hide the empty placeholder container (flex:1) so chip gets full space */
  .template-value > div:has(.placeholder) {
    display: none;
  }

  .sort-chip {
    min-width: fit-content;

    ${({ $disableSortOrder }) =>
      $disableSortOrder &&
      `
      .sort-order {
        opacity: 0.5;
        cursor: not-allowed;
        pointer-events: none;
      }
    `}
  }
`

const ProjectOverviewPage: FC = () => {
  const { user } = useGlobalContext()
  const { openForContext: openImportDialog } = useImportDialogContext()
  const bundleMode = getBundleModeFromUser(user)

  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  const {
    projectName,
    projectInfo,
    setQueryFilters,
    advancedFilter,
    setAdvancedFilter,
    displayFilters,
    viewGroupBy,
    viewGroupByDesc,
    updateViewGroupBy,
    tasksMap,
    updateExpanded,
    getSlicerCountsArgs,
    onSyncData,
    movingEntities,
    closeMoveDialog,
    onEntitiesCreated,
  } = useProjectOverviewContext()

  const slicerCountsSource = useCallback<GetSlicerCountsSource>(
    (sliceType) => ({ entity: 'task', args: getSlicerCountsArgs(sliceType) }),
    [getSlicerCountsArgs],
  )
  const { buildReviewContextMenu } = useEntityListsContext()
  const { getParentFolderIds } = useProjectFoldersContext()
  const handleMoveComplete = useCallback<OnMoveComplete>(
    (folderId) => {
      const folderIdsToExpand = [folderId, ...getParentFolderIds(folderId)]
      updateExpanded((previous) => {
        if (typeof previous === 'boolean') {
          return previous ? previous : Object.fromEntries(folderIdsToExpand.map((id) => [id, true]))
        }
        return {
          ...previous,
          ...Object.fromEntries(folderIdsToExpand.map((id) => [id, true])),
        }
      })
    },
    [getParentFolderIds, updateExpanded],
  )

  const onAddToList = useMemo<OnAddToList>(
    () => (row: SimpleTableRow, selectedRows: string[]) => {
      const entityType = row.data?.entityType === 'task' ? 'task' : 'folder'
      const selectedEntities = selectedRows.map((entityId) => ({ entityId, entityType }))
      return buildReviewContextMenu(entityType, selectedEntities)
    },
    [buildReviewContextMenu],
  )

  const { sorting, updateSorting } = useColumnSettingsContext()
  const nameSortDesc = sorting?.[0]?.id === 'name' ? sorting[0].desc : false

  // Build group-by dropdown options
  const groupedFields = useGetGroupedFields({ scope: 'task' })
  const viewGroupByOptions = useMemo(() => {
    return [
      { id: 'hierarchy', label: 'Hierarchy', icon: 'account_tree', sortOrder: true },
      { id: 'folder', label: 'Folder', icon: 'folder', sortOrder: true },
      ...groupedFields.map((field) => ({
        id: field.value,
        label: field.label,
        icon: field.icon,
        sortOrder: true,
      })),
    ]
  }, [groupedFields])

  const viewGroupByValue = useMemo(() => {
    // undefined = view settings not loaded yet — keep dropdown empty so the
    // user doesn't see a "Hierarchy" default flicker before the saved value arrives.
    if (viewGroupBy === undefined) return []
    return viewGroupByOptions
      .filter((o) => o.id === (viewGroupBy === 'none' ? undefined : viewGroupBy ?? 'hierarchy'))
      .map((o) => ({
        ...o,
        sortOrder: o.id === 'folder' || o.id === 'hierarchy' ? !nameSortDesc : !viewGroupByDesc,
      }))
  }, [viewGroupBy, viewGroupByOptions, viewGroupByDesc, nameSortDesc])

  const handleViewGroupByChange = (values: { id: string; sortOrder?: boolean }[]) => {
    const value = values[0]
    if (!value) {
      // X clicked — flat list (no grouping)
      updateViewGroupBy('none')
      return
    }
    const desc = value.sortOrder === false
    if (value.id === 'hierarchy' || value.id === 'folder') {
      const targetView = value.id === 'hierarchy' ? null : 'folder'
      if (viewGroupBy === targetView) {
        if (desc !== nameSortDesc) {
          updateSorting([{ id: 'name', desc }])
        }
        return
      }
      updateViewGroupBy(targetView)
      return
    }
    // sortOrder: true = ascending, desc: false = ascending
    updateViewGroupBy(value.id, desc)
  }

  const { isPanelOpen } = useSettingsPanel()
  //   table contexts
  const { setSelectedCells } = useSelectionCellsContext()

  // load slicer remote config
  const { sliceType, setPinnedSlice, ...slicer } = useSlicerContext()

  const handleFiltersChange = (newQueryFilters: QueryFilter) => {
    // Update the stored QueryFilter directly
    setQueryFilters(newQueryFilters)
  }

  const { getGoToEntityData } = useGoToEntity()

  // select the entity in the table and expand its parent folders
  const handleUriOpen = (entity: DetailsPanelEntityData, source: 'uri' | 'url') => {
    console.debug('URI found, selecting and expanding folders to entity:', entity.name)

    // Get the data needed to navigate to this entity
    const data = getGoToEntityData(entity.id, entity.entityType as any, {
      folder: entity.folder?.id,
    })

    // The flat folder view (Task progress) lists every folder, so it keeps its layout:
    // a task is a card in its folder's row there.
    const isFlatFolderView = viewGroupBy === 'folder'
    const rowId =
      isFlatFolderView && entity.entityType === 'task' && entity.folder?.id
        ? entity.folder.id
        : data.entityId

    // Only reset view state
    if (source === 'uri') {
      setQueryFilters({})
      if (advancedFilter) setAdvancedFilter?.(undefined)
      // switches to hierarchy and syncs groupBy in one server call
      if (!isFlatFolderView) updateViewGroupBy(null)
    }

    // Expand folders in both table and slicer (the flat folder view has no parents to open)
    if (!isFlatFolderView) updateExpanded(data.expandedFolders)
    if (!slicer.slices.some(({ id }) => id === 'hierarchy')) {
      slicer.setPanelSliceType(sliceType, 'hierarchy')
    }
    slicer.setPanelExpanded('hierarchy', data.expandedFolders)
    slicer.setPanelSelection('hierarchy', data.selectedFolders)

    // Select the entity in the table
    setSelectedCells(new Set([getCellId(rowId, 'name'), getCellId(rowId, ROW_SELECTION_COLUMN_ID)]))
  }

  const [slicerSize, handleResizeEnd] = useSlicerSplitter()

  return (
    <main style={{ gap: 4 }}>
      <Splitter
        layout="horizontal"
        style={{ width: '100%', height: '100%' }}
        onResizeEnd={handleResizeEnd}
      >
        <SplitterPanel size={slicerSize[0]} style={{ overflow: 'hidden' }}>
          <Section wrap style={{ height: '100%' }}>
            <Slicer
              sliceFields={SLICER_PAGES_CONFIG.overview.fields}
              entityTypes={['task', 'folder']}
              countsSource={slicerCountsSource}
              onAddToList={onAddToList}
              enableSplit
            />
          </Section>
        </SplitterPanel>
        <SplitterPanel size={slicerSize[1]}>
          <Section wrap direction="column" style={{ height: '100%' }}>
            <OverviewExportSource />
            <Toolbar>
              <ProjectNewEntityHost showButton onNewEntities={onEntitiesCreated} />
              <OverviewActions />
              <SearchFilterWrapper
                queryFilters={displayFilters}
                onChange={handleFiltersChange}
                advancedFilter={advancedFilter}
                onAdvancedFilterChange={setAdvancedFilter}
                scopes={SCOPES}
                projectNames={projectName ? [projectName] : []}
                // @ts-expect-error: projectInfo is never matching, whatever
                projectInfo={projectInfo}
                tasksMap={tasksMap}
                data={{}}
              />
              <SyncButton topics={['entity.folder', 'entity.task']} onSync={onSyncData} />
              <GroupByDropdown
                title="Group by"
                options={viewGroupByOptions}
                value={viewGroupByValue}
                onChange={handleViewGroupByChange}
                multiSelect={false}
              />
              <ExpandRowsButton />
              <TableExportButton onImport={() => openImportDialog('hierarchy', projectName)} />
              <Actions
                entities={[]}
                entityType={undefined}
                isLoadingEntity={false}
                projectActionsProjectName={projectName}
                onNavigate={navigate}
                onSetSearchParams={setSearchParams}
                searchParams={searchParams}
                bundleMode={bundleMode}
                align="right"
              />
              <AddonToolbarItems page="overview" />
              <CustomizeButton />
            </Toolbar>
            <Splitter
              layout="horizontal"
              stateKey="overview-splitter-settings"
              stateStorage="local"
              style={{ width: '100%', height: '100%', overflow: 'hidden' }}
              gutterSize={!isPanelOpen ? 0 : 4}
            >
              <SplitterPanel size={82}>
                <DetailsPanelSplitter
                  layout="horizontal"
                  stateKey="overview-splitter-details"
                  stateStorage="local"
                  style={{ width: '100%', height: '100%' }}
                >
                  <SplitterPanel size={70}>
                    <ProjectOverviewTable />
                  </SplitterPanel>

                  <SplitterPanel
                    size={30}
                    style={{
                      zIndex: 300,
                      minWidth: 300,
                    }}
                    className="details"
                  >
                    <ProjectOverviewDetailsPanel
                      // @ts-expect-error: projectInfo is never matching, whatever

                      projectInfo={projectInfo}
                      projectName={projectName}
                      onUriOpen={handleUriOpen}
                    />
                  </SplitterPanel>
                </DetailsPanelSplitter>
              </SplitterPanel>
              {isPanelOpen ? (
                <SplitterPanel
                  size={18}
                  style={{
                    zIndex: 500,
                  }}
                >
                  <ProjectOverviewSettings />
                </SplitterPanel>
              ) : (
                <SplitterPanel style={{ maxWidth: 0 }}></SplitterPanel>
              )}
            </Splitter>
          </Section>
        </SplitterPanel>
      </Splitter>
      <MoveEntityDialog
        projectName={projectName}
        movingEntities={movingEntities}
        onClose={closeMoveDialog}
        onMoveComplete={handleMoveComplete}
      />
    </main>
  )
}

export default ProjectOverviewPage
