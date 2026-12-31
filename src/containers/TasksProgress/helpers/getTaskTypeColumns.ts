import type { FolderRow } from './formatTaskProgressForTable'

/**
 * The task types that need a column, in the order of the project's task types, and how many tasks
 * most of the folders have of each (the larger number when it is a draw).
 */
export const getTaskTypeColumns = (tableData: FolderRow[], taskTypes: { name: string }[]) => {
  // for each task type: how many folders have that many tasks
  const foldersByTasks = new Map<string, Map<number, number>>()
  for (const row of tableData) {
    if (row.__isParent) continue
    for (const value of Object.values(row)) {
      if (!value || typeof value !== 'object' || !('taskType' in value)) continue
      const folders = foldersByTasks.get(value.taskType) ?? new Map<number, number>()
      foldersByTasks.set(value.taskType, folders)
      folders.set(value.tasks.length, (folders.get(value.tasks.length) ?? 0) + 1)
    }
  }

  const majorityTasksNumber: Record<string, number> = {}
  for (const [taskType, folders] of foldersByTasks) {
    const [[tasks]] = [...folders].sort((a, b) => b[1] - a[1] || b[0] - a[0])
    majorityTasksNumber[taskType] = tasks
  }

  const position = (name: string) => taskTypes.findIndex((type) => type.name === name)
  return {
    taskTypeKeys: [...foldersByTasks.keys()].sort((a, b) => position(a) - position(b)),
    majorityTasksNumber,
  }
}
