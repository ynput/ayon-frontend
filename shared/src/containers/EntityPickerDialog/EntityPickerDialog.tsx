// This components lets you pick a specific entity from the tree table.
// Each entity type has it's own table

import { RowSelectionState } from '@tanstack/react-table'
import { FC, useEffect, useRef, useState } from 'react'
import { entityHierarchies, searchResultToLink } from './util'
import EntityTypeTable from './components/EntityTypeTable'
import { useProjectSearchPick } from './hooks/useProjectSearchPick'
import { useSearchPicks } from './hooks/useSearchPicks'
import { ContributionView, type ProjectSearchPickResult } from '@ynput/ayon-addon'
import { SimpleTableProvider } from '@shared/containers/SimpleTable/context/simple-table'
import { EmptyPlaceholder } from '@shared/components/EmptyPlaceholder/EmptyPlaceholder'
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
  useProjectFoldersContext,
} from '@shared/context'

const COL_MAX_WIDTH = 600
// the search results with their preview
const SEARCH_MIN_WIDTH = 1200

// the addon's search: its field, and its results while there is a query
const SearchSlot = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 0;
  margin-bottom: var(--base-gap-medium);

  &.active {
    flex: 1;
    margin-bottom: 0;
  }
`

// the search before anything is typed: what it finds, and the way to the columns
const SearchStart = styled(EmptyPlaceholder)`
  position: static;
  transform: none;
  flex: 1;
  margin: auto;
  justify-content: center;
`

// a text button in the dialog's footer: the default hover is the dialog's own surface
const FooterButton = styled(Button)`
  &&:hover {
    background-color: var(--md-sys-color-surface-container-highest-hover);
  }
  &&:active {
    background-color: var(--md-sys-color-surface-container-highest-active);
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

// what browsing the project can pick by default: the deepest selected row of these
const BROWSE_PICK_TYPES: PickerEntityType[] = ['folder', 'task', 'version']
// the columns while browsing, in their order; tasks and products open from a folder
const BROWSE_COLUMNS: PickerEntityType[] = ['folder', 'task', 'product', 'version']
// a selection in one column of a path clears the other: a folder holds tasks or products
const BROWSE_EXCLUSIVE: Partial<Record<PickerEntityType, PickerEntityType[]>> = {
  task: ['product', 'version'],
  product: ['task'],
}
// the columns a selection opens: emptying it hides them, so their selection goes too
const BROWSE_CHILDREN: Partial<Record<PickerEntityType, PickerEntityType[]>> = {
  folder: ['task', 'product', 'version'],
  product: ['version'],
}

export interface EntityPickerDialogProps extends Pick<DialogProps, 'onClose'> {
  projectName: string // The name of the project
  // The type of entity to pick. Without it the dialog browses the project like a file browser:
  // folders, then the tasks and products of the selected folder, then the versions of the selected
  // product, and picks the deepest selected row of `entityTypes`
  entityType?: PickerEntityType
  entityTypes?: PickerEntityType[] // What browsing can pick, default folders, tasks and versions
  initialQuery?: string // The project search query the dialog opens with
  initialSelection?: Partial<PickerSelection> // Initial selection of entities
  isMultiSelect?: boolean // Whether to allow multiple selection
  // Callback with the selected ids, their entities and their type (one type, also when browsing)
  onSubmit: (selection: string[], entities: PickedEntity[], entityType: PickerEntityType) => void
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
  entityTypes,
  initialQuery,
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

  // keys go to the dialog, Escape closes it and not what is behind it. Also while loading: the
  // disabled submit button drops the focus.
  const dialogRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!dialogRef.current?.contains(document.activeElement)) dialogRef.current?.focus()
  }, [isLoading])

  const isBrowsing = !entityType
  const pickTypes = entityType ? [entityType] : entityTypes ?? BROWSE_PICK_TYPES

  // helper function to set the row selection for each entity type
  const setEntityRowSelection = (selection: RowSelectionState, type: PickerEntityType) => {
    const cleared = !isBrowsing
      ? []
      : Object.values(selection).some(Boolean)
      ? BROWSE_EXCLUSIVE[type]
      : BROWSE_CHILDREN[type]
    setRowSelection((prev) => ({
      ...prev,
      ...Object.fromEntries((cleared ?? []).map((other) => [other, {}])),
      [type]: selection,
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

  // Get the complete hierarchy for the target entity type! Browsing has every column
  const entityHierarchy = entityType ? entityHierarchies[entityType] : BROWSE_COLUMNS

  const canFilterReviewables = !!showReviewablesSwitch && entityHierarchy.includes('product')
  const [reviewablesOnlyEnabled, setReviewablesOnlyEnabled] = useState(defaultReviewablesOnly)
  const reviewablesOnly = canFilterReviewables && reviewablesOnlyEnabled

  const projectSearch = useProjectSearchPick(pickTypes)
  const { folders: allFolders } = useProjectFoldersContext()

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

  // browsing picks the deepest selected row, a product only opens its versions
  const targetType: PickerEntityType | undefined =
    entityType ?? [...BROWSE_COLUMNS].reverse().find((type) => entitySelection[type]?.length)
  const canPickTarget = !!targetType && pickTypes.includes(targetType)
  const targetSelection = (targetType && entitySelection[targetType]) || []

  // When reviewableRequired is set and we're picking versions, disable any
  // version returned by the query that does not have reviewables.
  const nonReviewableVersionIds =
    reviewableRequired && pickTypes.includes('version')
      ? entityData.version.data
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
    entityTypes: pickTypes,
    initialQuery,
    isMultiSelect,
    rowSelection,
    setEntityRowSelection,
    canSearch: !!projectSearch.contribution,
    folders: allFolders as FolderListItem[],
    setExpanded,
    resetColumnSearch: () => setSearch(EMPTY_SEARCH),
  })
  // search first: with a project search the dialog opens on it, "Browse project" shows the
  // columns. A query shows its results either way; an initial selection opens on the columns, at it.
  const canSearch = !!projectSearch.contribution
  const hasInitialSelection = Object.values(initSelectionState).some(
    (selection) => Object.keys(selection).length,
  )
  const [isBrowseChosen, setBrowseChosen] = useState(hasInitialSelection && !initialQuery)
  const isProjectSearching = canSearch && (searchPicks.isSearching || !isBrowseChosen)
  // the columns, with the search picks selected in them
  const browseProject = () => {
    setBrowseChosen(true)
    searchPicks.setQuery('')
  }
  const searchProject = () => {
    setBrowseChosen(false)
    dialogRef.current?.querySelector<HTMLInputElement>('input[aria-label="Search"]')?.focus()
  }

  // the hidden tables don't change the selection while searching
  usePreserveChildSelectionByName({
    // tasks and products are siblings when browsing, not a chain
    entityHierarchy: isBrowsing ? entityHierarchies.version : entityHierarchy,
    // a task picked while products load wins over a product matched by name
    exclusive: isBrowsing ? BROWSE_EXCLUSIVE : undefined,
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
  const submit = (ids: string[], type: PickerEntityType, picked: SearchEntityLink[] = []) => {
    const loaded = [...entityData[type].data, ...searchPicks.picks, ...picked]
    onSubmit(
      ids,
      ids.map((id) => loaded.find((entity) => entity.id === id)),
      type,
    )
  }

  const getSearchDisabledReason = (result: ProjectSearchPickResult) => {
    if (effectiveDisabledIds.includes(result.entityId)) {
      return effectiveGetDisabledMessage(result.entityId) || disabledMessage
    }
    if (reviewableRequired && result.version?.hasReviewables === false) {
      return 'Version has no reviewables'
    }
    return undefined
  }

  // a selected result can be deselected even when it can't be selected
  const toggleSearchResult = (result: ProjectSearchPickResult) => {
    const isSelected = !!rowSelection[result.entityType as PickerEntityType]?.[result.entityId]
    if (!isSelected && getSearchDisabledReason(result)) return
    searchPicks.toggle(searchResultToLink(result))
  }

  // Enter on a result picks only it, like a double-click on a row
  const submitSearchResult = (result: ProjectSearchPickResult) => {
    if (isLoading || getSearchDisabledReason(result)) return
    const link = searchResultToLink(result)
    submit([link.id], link.entityType as PickerEntityType, [link])
  }

  const toggleReviewablesOnly = () => {
    const enabling = !reviewablesOnlyEnabled
    setReviewablesOnlyEnabled(enabling)
    // hidden-row cleanup is paused while searching
    if (!enabling || !pickTypes.includes('version')) return
    const selection = rowSelection.version || {}
    const known = [...entityData.version.data, ...searchPicks.picks]
    const dropped = Object.keys(selection).filter((id) =>
      known.some((entity) => entity.id === id && entity.hasReviewables === false),
    )
    if (!dropped.length) return
    setEntityRowSelection(
      Object.fromEntries(Object.entries(selection).filter(([id]) => !dropped.includes(id))),
      'version',
    )
  }

  const handleSubmit = () => {
    // check the target entity has a selection
    if (!targetType || !canPickTarget || !targetSelection.length) {
      return
    }
    const selection = isMultiSelect ? targetSelection : targetSelection.slice(0, 1)
    // Call the onSubmit callback with the selected entity ids
    submit(selection, targetType)
  }

  const selectedCount = targetSelection.length
  // what the button picks; browsing a product asks for one of its versions
  const submitNoun = targetType === 'product' && !canPickTarget ? 'version' : targetType
  // picks can be hidden by the query
  const submitLabel = !submitNoun
    ? 'Select'
    : isMultiSelect && selectedCount && canPickTarget
    ? `Select ${selectedCount} ${submitNoun}${selectedCount === 1 ? '' : 's'}`
    : `Select ${submitNoun}${isMultiSelect ? 's' : ''}`

  // the columns: all of the type's hierarchy, or while browsing the ones the selection opened
  const columns = isBrowsing
    ? BROWSE_COLUMNS.filter(
        (type) =>
          type === 'folder' ||
          (type === 'version'
            ? !!entitySelection.product?.length
            : !!entitySelection.folder?.length),
      )
    : entityHierarchy

  //   based on the entity type, we need to create a new table for each parent
  return (
    <Dialog
      {...props}
      // Escape closes the picker only, not also the table or panel behind it (their listeners
      // are on the document)
      onClose={(e) => {
        if ('key' in e) e.stopPropagation()
        props.onClose?.(e)
      }}
      ref={dialogRef}
      className="entity-picker-dialog block-shortcuts"
      header={entityType ? `Select ${upperFirst(entityType)}` : 'Find in project'}
      isOpen
      size="full"
      style={{
        height: '80vh',
        maxWidth: Math.max(
          (isBrowsing ? BROWSE_COLUMNS.length : entityHierarchy.length) * COL_MAX_WIDTH,
          isProjectSearching ? SEARCH_MIN_WIDTH : 0,
        ),
      }}
      footer={
        <>
          {canFilterReviewables && (
            <SwitchButton
              label="Show reviewables only"
              value={reviewablesOnlyEnabled}
              onClick={toggleReviewablesOnly}
              style={{ width: 'fit-content', marginRight: 'auto' }}
              // the focus stays in the search field
              onMouseDown={(e) => isProjectSearching && e.preventDefault()}
            />
          )}
          {canSearch && (
            <FooterButton
              label={isProjectSearching ? 'Browse project' : 'Search project'}
              icon={isProjectSearching ? 'account_tree' : 'search'}
              variant="text"
              onClick={isProjectSearching ? browseProject : searchProject}
              style={canFilterReviewables ? undefined : { marginRight: 'auto' }}
            />
          )}
          {showMoveToRoot && onMoveToRoot && (
            <FooterButton label="Move to root" variant="text" onClick={onMoveToRoot} />
          )}
          <Button
            label={submitLabel}
            variant="filled"
            disabled={!canPickTarget || !targetSelection.length || isLoading}
            // @ts-ignore
            loading={isLoading}
            onClick={handleSubmit}
          />
        </>
      }
    >
      {projectSearch.contribution && (
        <SearchSlot className={searchPicks.isSearching ? 'active' : undefined}>
          <ContributionView
            contribution={projectSearch.contribution}
            context={{
              projectName,
              entityTypes: projectSearch.entityTypes,
              query: searchPicks.query,
              onQueryChange: searchPicks.setQuery,
              // the server filters versions only
              reviewablesOnly: reviewablesOnly && pickTypes.includes('version'),
              multiSelect: !!isMultiSelect,
              selectedIds: pickTypes.flatMap((type) => entitySelection[type] || []),
              getDisabledReason: getSearchDisabledReason,
              onToggle: toggleSearchResult,
              onSubmit: submitSearchResult,
            }}
          />
        </SearchSlot>
      )}
      {isProjectSearching && !searchPicks.isSearching && (
        <SearchStart
          icon="search"
          message={`Search ${pickTypes.map((type) => `${type}s`).join(', ')} across the project`}
        >
          <Button
            label="Browse project"
            icon="account_tree"
            variant="tonal"
            // the focus stays in the search field
            onMouseDown={(e) => e.preventDefault()}
            onClick={browseProject}
          />
        </SearchStart>
      )}
      {/* hidden, not unmounted: the columns keep their scroll */}
      <TablesContainer className={isProjectSearching ? 'hidden' : undefined}>
        {columns.map((tableEntityType) => (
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
              isMultiSelect={
                isBrowsing
                  ? !!isMultiSelect && pickTypes.includes(tableEntityType)
                  : tableEntityType === entityType
                  ? !!isMultiSelect
                  : true
              }
              onRowSubmit={(id) =>
                pickTypes.includes(tableEntityType) ? submit([id], tableEntityType) : undefined
              }
              onScrollBottom={() => handleFetchNextPage(tableEntityType)}
              // bring a preselected or revealed row into view, it can be far down a long list
              // (once the columns show: a hidden table has no rows to scroll to)
              scrollToRowId={
                isProjectSearching
                  ? undefined
                  : searchPicks.revealedIds[tableEntityType] ??
                    Object.keys(initSelectionState[tableEntityType])[0]
              }
              // keep the focus in the search bar
              focusScrolledRow={!projectSearch.contribution}
            />
          </SimpleTableProvider>
        ))}
      </TablesContainer>
    </Dialog>
  )
}
