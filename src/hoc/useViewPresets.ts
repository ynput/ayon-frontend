import { useMemo } from 'react'
import { useOptionalProjectContext } from '@shared/context'
import { getTaskProgressViewSettings } from '@shared/containers/ProjectTreeTable'
import type { ViewPreset } from '@shared/containers/Views/types'
import { DEFAULT_COLUMNS_FOLDER, DEFAULT_COLUMNS_TASK } from '@pages/ProjectsPage/constants'

// what the Overview shows when a view does not list a column
const OVERVIEW_DEFAULT_COLUMNS = Object.keys({
  ...DEFAULT_COLUMNS_TASK,
  ...DEFAULT_COLUMNS_FOLDER,
  entityType: true,
})

// The ready-made views a page ships with, by view type.
export const useViewPresets = (viewType?: string): ViewPreset[] | undefined => {
  const { projectName, taskTypes } = useOptionalProjectContext() || {}
  // by content: the project info is a new object after every refetch
  const taskTypesKey = JSON.stringify((taskTypes || []).map(({ name }) => name))

  return useMemo(() => {
    const names: string[] = JSON.parse(taskTypesKey)
    if (viewType !== 'overview' || !projectName || !names.length) return undefined

    // Task progress: a column per task type, in the project's order. The view leaves out the
    // columns without tasks in scope.
    return [
      {
        id: 'taskProgress',
        label: 'Task progress',
        icon: 'view_week',
        settings: getTaskProgressViewSettings(names, OVERVIEW_DEFAULT_COLUMNS),
      },
    ]
  }, [viewType, projectName, taskTypesKey])
}
