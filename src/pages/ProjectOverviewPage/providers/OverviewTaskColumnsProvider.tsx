import { FC, ReactNode, useMemo } from 'react'
import {
  getTaskTypesInScope,
  TaskColumnsProvider,
  useGroupCounts,
  useProjectTableContext,
} from '@shared/containers/ProjectTreeTable'
import { useOverviewViewSettings, useViewsContext, useViewUpdateHelper } from '@shared/containers'
import { useProjectFoldersContext } from '@shared/context'
import { useProjectOverviewContext } from '../context/project-overview'

const BY_TASK_TYPE = { id: 'taskType', desc: false }

// The Overview's task columns: fed by the rows on screen, "expand all rows" saved in the view.
// With the view's dynamicTaskColumns, a column is left out while no task in scope (the slicer's
// selection, the filter and the search) is of its type.
const OverviewTaskColumnsProvider: FC<{ children: ReactNode; disabled?: boolean }> = ({
  children,
  disabled,
}) => {
  const {
    projectName,
    visibleEntityIds,
    taskFilters,
    folderFilters,
    selectedFolders,
    selectedTaskIds,
  } = useProjectOverviewContext()
  const { showHierarchy, isFlatFolderView } = useProjectTableContext()
  const { getFolderIdsWithoutChildren } = useProjectFoldersContext()
  const { viewSettings, isLoadingViews } = useViewsContext()
  const { updateViewSettings } = useViewUpdateHelper()
  const { expandRows, onUpdateExpandRows, dynamicTaskColumns } = useOverviewViewSettings({
    viewSettings,
    updateViewSettings,
  })
  // the flat task list and group-by modes show tasks as rows
  const enabled = !disabled && (showHierarchy || !!isFlatFolderView)

  // the arguments of the page's task stats, so they share a cache entry
  const folderIds = useMemo(
    () => getFolderIdsWithoutChildren(selectedFolders),
    [selectedFolders, getFolderIdsWithoutChildren],
  )
  const { counts, complete, isLoading } = useGroupCounts({
    entity: 'task',
    groupBy: BY_TASK_TYPE,
    skip: !enabled || !dynamicTaskColumns || isLoadingViews,
    args: {
      projectName,
      filter: taskFilters.filterString || undefined,
      folderFilter: folderFilters.filterString || undefined,
      search: taskFilters.search || undefined,
      folderIds: folderIds.length ? folderIds : undefined,
      taskIds: selectedTaskIds.length ? selectedTaskIds : undefined,
    },
  })
  // by content: a new set rebuilds the table's columns
  const typesKey = useMemo(() => {
    const types = getTaskTypesInScope(counts, complete, isLoading || isLoadingViews)
    return types ? JSON.stringify([...types].sort()) : ''
  }, [counts, complete, isLoading, isLoadingViews])
  const typesInScope = useMemo(
    () =>
      enabled && dynamicTaskColumns && typesKey ? new Set<string>(JSON.parse(typesKey)) : undefined,
    [enabled, dynamicTaskColumns, typesKey],
  )

  return (
    <TaskColumnsProvider
      visibleEntityIds={visibleEntityIds}
      enabled={enabled}
      // search bar and slicer: the cards they don't match are greyed out
      taskFilter={taskFilters.filterString}
      taskSearch={taskFilters.search}
      isAllExpanded={expandRows}
      onAllExpandedChange={onUpdateExpandRows}
      typesInScope={typesInScope}
    >
      {children}
    </TaskColumnsProvider>
  )
}

export default OverviewTaskColumnsProvider
