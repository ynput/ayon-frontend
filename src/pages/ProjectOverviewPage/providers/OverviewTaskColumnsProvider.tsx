import { FC, ReactNode, useMemo } from 'react'
import {
  TaskColumnsProvider,
  useProjectTableContext,
  type TaskColumnStatsArgs,
} from '@shared/containers/ProjectTreeTable'
import { useOverviewViewSettings, useViewsContext, useViewUpdateHelper } from '@shared/containers'
import { useProjectOverviewContext } from '../context/project-overview'

// The Overview's task columns: fed by the rows on screen, "expand all rows" saved in the view.
// With the view's dynamicTaskColumns, a column is left out until a row loaded so far has a task of
// its type that the filter and search match.
const OverviewTaskColumnsProvider: FC<{ children: ReactNode; disabled?: boolean }> = ({
  children,
  disabled,
}) => {
  const { visibleEntityIds, taskFilters, taskStatsArgs } = useProjectOverviewContext()
  const { showHierarchy, isFlatFolderView } = useProjectTableContext()
  const { viewSettings } = useViewsContext()
  const { updateViewSettings } = useViewUpdateHelper()
  const { expandRows, onUpdateExpandRows, dynamicTaskColumns } = useOverviewViewSettings({
    viewSettings,
    updateViewSettings,
  })
  // the flat task list and group-by modes show tasks as rows
  const enabled = !disabled && (showHierarchy || !!isFlatFolderView)

  // by content (a new object each render), without the targets: the footer asks for its own
  const statsArgsKey = taskStatsArgs ? JSON.stringify({ ...taskStatsArgs, targets: undefined }) : ''
  const statsArgs = useMemo<TaskColumnStatsArgs | undefined>(
    () => (statsArgsKey ? JSON.parse(statsArgsKey) : undefined),
    [statsArgsKey],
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
      hideEmptyColumns={enabled && dynamicTaskColumns}
      statsArgs={statsArgs}
    >
      {children}
    </TaskColumnsProvider>
  )
}

export default OverviewTaskColumnsProvider
