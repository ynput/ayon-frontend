// This components lets you pick a specific entity from the tree table.
// Each entity type has it's own table

import { RowSelectionState } from '@tanstack/react-table'
import { FC, useState } from 'react'
import { entityHierarchies } from './util'
import EntityTypeTable from './components/EntityTypeTable'
import { useProjectSearch } from './hooks/useProjectSearch'
import { useSearchPicks } from './hooks/useSearchPicks'
import { SimpleSearchField } from '@shared/components/SimpleSearchField'
import { SimpleTableProvider } from '@shared/containers/SimpleTable/context/simple-table'
import { Button, Dialog, DialogProps, SwitchButton } from '@ynput/ayon-react-components'
import styled from 'styled-components'
import { useGetEntityPickerData } from './hooks/useGetEntityPickerData'
import { upperFirst } from 'lodash'
import useExpandedWithInitialFolders from './hooks/useExpandedWithInitialFolders'
import { usePreserveChildSelectionByName } from './hooks/usePreserveChildSelectionByName'
import { useDeselectHiddenRows } from './hooks/useDeselectHiddenRows'
import type { FolderListItem, SearchEntityLink } from '@shared/api'
import {
  ProjectContextProvider,
  ProjectFoldersContextProvider,
  useOptionalProjectContext,
  useOptionalProjectFoldersContext,
} from '@shared/context'

const COL_MAX_WIDTH = 600

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-medium);
  margin-bottom: var(--base-gap-medium);

  .switch {
    margin-left: auto;
  }
`

const TablesContainer = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
  gap: var(--base-gap-large);
  height: 100%;
  overflow: hidden;
  flex: 1;

  &.hidden {
    display: none;
  }

  table {
    height: 100%;

    td:has(.path) {
      .value {
        font-weight: bold;
      }
    }
  }
`

export type PickerEntityType =
  | 'folder'
  | 'task'
  | 'product'
  | 'version'
  | 'representation'
  | 'workfile'
export type PickerSelection = Record<PickerEntityType, RowSelectionState>
export type PickerSearch = Record<PickerEntityType, string | undefined>
const EMPTY_SEARCH: PickerSearch = {
  folder: undefined,
  task: undefined,
  product: undefined,
  version: undefined,
  representation: undefined,
  workfile: undefined,
}
/** a picked entity as the picker loaded it, `undefined` when it isn't loaded (a later page) */
export type PickedEntity = SearchEntityLink | FolderListItem | undefined

export interface EntityPickerDialogProps extends Pick<DialogProps, 'onClose'> {
  projectName: string // The name of the project
  entityType: PickerEntityType // The type of entity to pick
  initialSelection?: Partial<PickerSelection> // Initial selection of entities
  isMultiSelect?: boolean // Whether to allow multiple selection
  onSubmit: (selection: string[], entities: PickedEntity[]) => void // Callback with the selected ids (and their entities)
  showMoveToRoot?: boolean // Whether to show "Move to root" button
  onMoveToRoot?: () => void // Callback when user clicks "Move to root"
  disabledIds?: string[] // IDs to display as disabled/unselectable
  disabledMessage?: string // Default tooltip message for disabled items
  getDisabledMessage?: (id: string) => string | undefined // Custom message per disabled item
  reviewableRequired?: boolean // When entityType is 'version', disable versions without reviewables
  showReviewablesSwitch?: boolean // Show a "Show reviewables only" switch
  defaultReviewablesOnly?: boolean // Initial value of the reviewables switch
  showTaskNames?: boolean // Show task names on products (featured version) and versions
  isLoading?: boolean // Whether the submit action is loading
}

// The picker reads the project (its types) and its folders from the page's providers. Where there
// are none, or they are another project's (the dashboard, the header, an addon), it brings its own.
export const EntityPickerDialog: FC<EntityPickerDialogProps> = (props) => {
  const project = useOptionalProjectContext()
  const folders = useOptionalProjectFoldersContext()
  const dialog = <EntityPickerDialogContent {...props} />

  if (project?.projectName !== props.projectName) {
    return (
      <ProjectContextProvider projectName={props.projectName}>
        <ProjectFoldersContextProvider projectName={props.projectName}>
          {dialog}
        </ProjectFoldersContextProvider>
      </ProjectContextProvider>
    )
  }
  if (folders?.projectName !== props.projectName) {
    return (
      <ProjectFoldersContextProvider projectName={props.projectName}>
        {dialog}
      </ProjectFoldersContextProvider>
    )
  }
  return dialog
}

const EntityPickerDialogContent: FC<EntityPickerDialogProps> = ({
  projectName,
  entityType,
  initialSelection,
  isMultiSelect,
  onSubmit,
  showMoveToRoot,
  onMoveToRoot,
  disabledIds = [],
  disabledMessage = 'Cannot select this item',
  getDisabledMessage,
  reviewableRequired,
  showReviewablesSwitch,
  defaultReviewablesOnly = false,
  showTaskNames,
  isLoading,
  ...props
}) => {
  const initSelectionState: PickerSelection = {
    folder: initialSelection?.folder || {},
    task: initialSelection?.task || {},
    product: initialSelection?.product || {},
    version: initialSelection?.version || {},
    representation: initialSelection?.representation || {},
    workfile: initialSelection?.workfile || {},
  }

  const [rowSelection, setRowSelection] = useState<PickerSelection>(initSelectionState)

  // helper function to set the row selection for each entity type
  const setEntityRowSelection = (selection: RowSelectionState, entityType: PickerEntityType) => {
    setRowSelection((prev) => ({
      ...prev,
      [entityType]: selection,
    }))
  }

  const [search, setSearch] = useState<PickerSearch>(EMPTY_SEARCH)

  // helper function to set the search for each entity type
  const setEntitySearch = (searchValue: string | undefined, entityType: PickerEntityType) => {
    setSearch((prev) => ({
      ...prev,
      [entityType]: searchValue,
    }))
  }

  // Get the complete hierarchy for the target entity type!
  const entityHierarchy = entityHierarchies[entityType]

  const canFilterReviewables = !!showReviewablesSwitch && entityHierarchy.includes('product')
  const [reviewablesOnlyEnabled, setReviewablesOnlyEnabled] = useState(defaultReviewablesOnly)
  const reviewablesOnly = canFilterReviewables && reviewablesOnlyEnabled

  const projectSearch = useProjectSearch({ projectName, entityType, reviewablesOnly })
  const isProjectSearching = projectSearch.isActive
  const searchResults = projectSearch.data

  // convert row selection into a list of ids for each entity type to make it easier to work with
  const entitySelection = Object.fromEntries(
    Object.entries(rowSelection).map(([type, selection]) => [
      type,
      Object.keys(selection).filter((id) => selection[id]),
    ]),
  ) as Record<PickerEntityType, string[]>

  const entityData = useGetEntityPickerData({
    entityType,
    projectName,
    search,
    selection: entitySelection,
    reviewablesOnly,
    includeTask: showTaskNames,
  })

  // When reviewableRequired is set and we're picking versions, disable any
  // version returned by the query that does not have reviewables.
  const nonReviewableVersionIds =
    reviewableRequired && entityType === 'version'
      ? [...entityData.version.data, ...searchResults]
          .filter((v) => 'hasReviewables' in v && v.hasReviewables === false)
          .map((v) => v.id)
      : []

  const effectiveDisabledIds =
    nonReviewableVersionIds.length > 0
      ? Array.from(new Set([...disabledIds, ...nonReviewableVersionIds]))
      : disabledIds

  const effectiveGetDisabledMessage = (id: string): string | undefined => {
    if (nonReviewableVersionIds.includes(id)) {
      return 'Version has no reviewables'
    }
    return getDisabledMessage?.(id)
  }

  const handleFetchNextPage = (entityType: PickerEntityType) => {
    const entityDataForType = entityData[entityType]
    if (entityDataForType?.hasNextPage && !entityDataForType.isFetchingNextPage) {
      entityDataForType.fetchNextPage?.()
    }
  }

  const [expanded, setExpanded] = useExpandedWithInitialFolders({
    foldersSelection: initSelectionState.folder,
    foldersData: entityData.folder,
  })

  const searchPicks = useSearchPicks({
    entityType,
    isMultiSelect,
    rowSelection,
    setEntityRowSelection,
    searchResults,
    isSearching: isProjectSearching,
    setQuery: projectSearch.setQuery,
    folders: entityData.folder.data as FolderListItem[],
    setExpanded,
    resetColumnSearch: () => setSearch(EMPTY_SEARCH),
  })

  // the hidden tables don't change the selection while searching
  usePreserveChildSelectionByName({
    entityHierarchy,
    entityData,
    rowSelection,
    setEntityRowSelection,
    paused: isProjectSearching,
  })

  useDeselectHiddenRows({
    entityHierarchy,
    entityData,
    rowSelection,
    setEntityRowSelection,
    initialSelection,
    searchedIds: searchPicks.searchedIds,
    paused: isProjectSearching,
  })

  // Process table data to filter out excluded IDs and mark disabled rows
  const recursivelyProcessRows = (
    row: { id: string; subRows: any[] },
    disabledIds: string[],
    parentIsDisabled: boolean,
  ) => {
    // Determine if the current row should be disabled.

    // A row is disabled if its parent is disabled OR its own ID is in the disabledIds list.
    const isDisabled = parentIsDisabled || disabledIds.includes(row.id)
    const disabledRowMessage = isDisabled
      ? effectiveGetDisabledMessage(row.id) || disabledMessage
      : undefined

    // Create a new row object with the updated disabled state.
    const newRow = {
      ...row,
      isDisabled,
      disabledMessage: disabledRowMessage,
    }

    // If the row has subRows, recursively process each of them.
    if (row.subRows && row.subRows.length > 0) {
      newRow.subRows = row.subRows.map((subRow: any) =>
        recursivelyProcessRows(subRow, disabledIds, isDisabled),
      )
    }

    return newRow
  }

  const processTableDataWithDisabled = (tableData: any) => {
    if (!effectiveDisabledIds || effectiveDisabledIds.length === 0) {
      return tableData
    }

    // Iterate over the top-level rows and start the recursive processing.
    return tableData.map((row: any) => recursivelyProcessRows(row, effectiveDisabledIds, false))
  }

  // the ids, and the picked entities from the loaded data
  const submit = (ids: string[]) => {
    const loaded = [...entityData[entityType].data, ...searchResults, ...searchPicks.picks]
    onSubmit(
      ids,
      ids.map((id) => loaded.find((entity) => entity.id === id)),
    )
  }

  const toggleReviewablesOnly = () => {
    const enabling = !reviewablesOnlyEnabled
    setReviewablesOnlyEnabled(enabling)
    // hidden-row cleanup is paused while searching
    if (!enabling || entityType !== 'version') return
    const selection = rowSelection[entityType] || {}
    const known = [...entityData.version.data, ...searchPicks.picks]
    const dropped = Object.keys(selection).filter((id) =>
      known.some((entity) => entity.id === id && entity.hasReviewables === false),
    )
    if (!dropped.length) return
    setEntityRowSelection(
      Object.fromEntries(Object.entries(selection).filter(([id]) => !dropped.includes(id))),
      entityType,
    )
  }

  const handleSubmit = () => {
    // check the target entity has a selection
    if (!entitySelection[entityType]?.length) {
      return
    }
    const selection = isMultiSelect
      ? entitySelection[entityType]
      : entitySelection[entityType].slice(0, 1)
    // Call the onSubmit callback with the selected entity ids
    submit(selection)
  }

  const selectedCount = entitySelection[entityType]?.length || 0
  // picks can be hidden by the query
  const submitLabel =
    isMultiSelect && selectedCount
      ? `Select ${selectedCount} ${entityType}${selectedCount === 1 ? '' : 's'}`
      : `Select ${entityType}${isMultiSelect ? 's' : ''}`

  //   based on the entity type, we need to create a new table for each parent
  return (
    <Dialog
      {...props}
      className="entity-picker-dialog block-shortcuts"
      header={`Select ${upperFirst(entityType)}`}
      isOpen
      size="full"
      style={{ height: '80vh', maxWidth: entityHierarchy.length * COL_MAX_WIDTH }}
      footer={
        <>
          {showMoveToRoot && onMoveToRoot && (
            <Button label="Move to root" variant="text" onClick={onMoveToRoot} />
          )}
          <Button
            label={submitLabel}
            variant="filled"
            disabled={!entitySelection[entityType]?.length || isLoading}
            // @ts-ignore
            loading={isLoading}
            onClick={handleSubmit}
          />
        </>
      }
    >
      {(projectSearch.enabled || canFilterReviewables) && (
        <Toolbar>
          {projectSearch.enabled && (
            <SimpleSearchField
              value={projectSearch.query}
              onChange={searchPicks.setQuery}
              placeholder={`Search ${entityType}s...`}
              autoFocus
            />
          )}
          {canFilterReviewables && (
            <SwitchButton
              className="switch"
              label="Show reviewables only"
              value={reviewablesOnlyEnabled}
              onClick={toggleReviewablesOnly}
              style={{ width: 'fit-content' }}
            />
          )}
        </Toolbar>
      )}
      {isProjectSearching && (
        <TablesContainer>
          <SimpleTableProvider
            rowSelection={rowSelection[entityType] || {}}
            onRowSelectionChange={searchPicks.onSelect}
          >
            <EntityTypeTable
              entityType={entityType}
              projectName={projectName}
              tableData={processTableDataWithDisabled(projectSearch.table)}
              isLoading={projectSearch.isLoading}
              error={projectSearch.error}
              isMultiSelect={!!isMultiSelect}
              onRowSubmit={(id) => submit([id])}
            />
          </SimpleTableProvider>
        </TablesContainer>
      )}
      {/* hidden, not unmounted: the columns keep their scroll */}
      <TablesContainer className={isProjectSearching ? 'hidden' : undefined}>
        {entityHierarchy.map((tableEntityType) => (
          <SimpleTableProvider
            rowSelection={rowSelection[tableEntityType] || {}}
            onRowSelectionChange={(s) => setEntityRowSelection(s, tableEntityType)}
            // expanded state is only used for folders, so we only pass it when the entity type is folder
            expanded={tableEntityType === 'folder' ? expanded : undefined}
            setExpanded={tableEntityType === 'folder' ? setExpanded : undefined}
            key={tableEntityType}
          >
            <EntityTypeTable
              key={tableEntityType}
              entityType={tableEntityType}
              projectName={projectName}
              search={search[tableEntityType]}
              tableData={processTableDataWithDisabled(entityData[tableEntityType]?.table || [])}
              isFolderHierarchy={tableEntityType === 'folder' && !search.folder}
              onSearch={(v) => setEntitySearch(v, tableEntityType)}
              isMultiSelect={tableEntityType === entityType ? !!isMultiSelect : true}
              onRowSubmit={(id) => (tableEntityType === entityType ? submit([id]) : undefined)}
              onScrollBottom={() => handleFetchNextPage(tableEntityType)}
              // bring a preselected or revealed row into view, it can be far down a long list
              scrollToRowId={
                searchPicks.revealedIds[tableEntityType] ??
                Object.keys(initSelectionState[tableEntityType])[0]
              }
              // keep the focus in the search bar
              focusScrolledRow={!projectSearch.enabled}
            />
          </SimpleTableProvider>
        ))}
      </TablesContainer>
    </Dialog>
  )
}
