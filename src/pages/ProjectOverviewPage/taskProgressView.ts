import { getTaskProgressViewSettings } from '@shared/containers/ProjectTreeTable'
import { DEFAULT_COLUMNS_FOLDER, DEFAULT_COLUMNS_TASK } from '@pages/ProjectsPage/constants'

// what the Overview shows when a view does not list a column
const OVERVIEW_DEFAULT_COLUMNS = Object.keys({
  ...DEFAULT_COLUMNS_TASK,
  ...DEFAULT_COLUMNS_FOLDER,
  entityType: true,
})

/**
 * The Overview's Task progress layout for a project: the flat folder list with a column per task
 * type, in the project's order (`taskTypes`: every task type's name). The view leaves out the
 * columns without tasks in scope.
 */
export const getTaskProgressSettings = (taskTypes: string[]) =>
  getTaskProgressViewSettings(taskTypes, OVERVIEW_DEFAULT_COLUMNS)
