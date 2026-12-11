import { useMemo } from 'react'
import { useOptionalProjectContext } from '@shared/context'
import type { ViewPreset } from '@shared/containers/Views/types'
import { getTaskProgressSettings } from '@pages/ProjectOverviewPage/taskProgressView'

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
        settings: getTaskProgressSettings(names),
      },
    ]
  }, [viewType, projectName, taskTypesKey])
}
